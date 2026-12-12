import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import { Index } from "@/routes/index";
import { rewrite, warmUp, write, type BaseRewriteResult, type Guard, type TuturLmRewriteResult } from "@/lib/api";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, warmUp: vi.fn(), rewrite: vi.fn(), write: vi.fn() };
});

type RewriteInput = { text: string; brief: string; seed: number; model: "tuturlm" | "base" };
const rewriteMock = vi.mocked(rewrite) as unknown as Mock<
  (body: RewriteInput) => Promise<TuturLmRewriteResult | BaseRewriteResult>
>;
const guard: Guard = { safety: [], style: [], checked: 1 };
const answer = (text: string) => ({ text, seconds: 1.2, guard });

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

async function readyToRewrite() {
  render(<Index />);
  await screen.findByText("Siap");
  fireEvent.change(screen.getByLabelText("Teks yang mau dirapikan"), { target: { value: "Draf yang kaku." } });
}

describe("Tutur Studio flows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(warmUp).mockResolvedValue(true);
  });

  it("renders TuturLM before the base answer and requests each model once", async () => {
    const tuturlm = deferred<TuturLmRewriteResult>();
    const base = deferred<BaseRewriteResult>();
    rewriteMock.mockImplementation(({ model }) =>
      model === "tuturlm" ? tuturlm.promise : base.promise,
    );
    await readyToRewrite();

    fireEvent.click(screen.getByRole("button", { name: "Rapikan" }));
    expect(rewriteMock).toHaveBeenCalledTimes(1);
    expect(rewriteMock).toHaveBeenLastCalledWith({
      text: "Draf yang kaku.",
      brief: "",
      seed: 7,
      model: "tuturlm",
    });

    await act(async () => {
      tuturlm.resolve({ blocked: false, draft_guard: guard, tuturlm: answer("Hasil TuturLM.") });
      await tuturlm.promise;
    });
    expect(await screen.findByText("Hasil TuturLM.")).toBeInTheDocument();
    expect(rewriteMock).toHaveBeenCalledTimes(2);
    expect(rewriteMock).toHaveBeenLastCalledWith({
      text: "Draf yang kaku.",
      brief: "",
      seed: 7,
      model: "base",
    });

    await act(async () => {
      base.resolve({ blocked: false, base: answer("Hasil base.") });
      await base.promise;
    });
    expect(await screen.findByText("Hasil base.")).toBeInTheDocument();
  });

  it("does not request the base model when the draft is blocked", async () => {
    rewriteMock.mockResolvedValue({
      blocked: true,
      draft_guard: { safety: ["kekerasan"], style: [], checked: 1 },
    });
    await readyToRewrite();

    fireEvent.click(screen.getByRole("button", { name: "Rapikan" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("kekerasan");
    expect(rewriteMock).toHaveBeenCalledTimes(1);
  });

  it("uses the generated draft as TuturLM input in write mode", async () => {
    vi.mocked(write).mockResolvedValue({ blocked: false, draft: answer("Draf dari base.") });
    rewriteMock.mockResolvedValue({
      blocked: false,
      draft_guard: guard,
      tuturlm: answer("Draf yang sudah natural."),
    });
    render(<Index />);
    await screen.findByText("Siap");

    const writeTab = screen.getByRole("tab", { name: "Tulis dari nol" });
    fireEvent.mouseDown(writeTab, { button: 0, ctrlKey: false });
    fireEvent.click(writeTab);
    fireEvent.click(screen.getByRole("button", { name: "Caption kopi" }));
    const expectedBrief = (screen.getByLabelText("Kebutuhan") as HTMLTextAreaElement).value;
    fireEvent.click(screen.getByRole("button", { name: "Tulis & rapikan" }));

    expect(await screen.findByText("Draf dari base.")).toBeInTheDocument();
    expect(await screen.findByText("Draf yang sudah natural.")).toBeInTheDocument();
    expect(vi.mocked(write)).toHaveBeenCalledWith({ brief: expectedBrief, seed: 7 });
    expect(rewriteMock).toHaveBeenCalledWith({
      text: "Draf dari base.",
      brief: expectedBrief,
      seed: 7,
      model: "tuturlm",
    });
    expect(screen.queryByText("Draf asli menurut White Circle")).not.toBeInTheDocument();
  });
});
