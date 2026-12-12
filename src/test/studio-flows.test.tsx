import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Index } from "@/routes/index";
import { rewriteStream, warmUp, writeStream, type Guard, type StreamHandlers, type StreamOutcome } from "@/lib/api";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, warmUp: vi.fn(), rewriteStream: vi.fn(), writeStream: vi.fn() };
});

const rewriteMock = vi.mocked(rewriteStream);
const writeMock = vi.mocked(writeStream);
const guard: Guard = { safety: [], style: [], checked: 1 };
const done = (text: string): StreamOutcome => ({ blocked: false, answer: { text, seconds: 1.2, guard } });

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

describe("Tutur Studio streaming flows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(warmUp).mockResolvedValue(true);
  });

  it("streams TuturLM tokens first, then requests base only after TuturLM is done", async () => {
    const tuturlm = deferred<StreamOutcome>();
    const base = deferred<StreamOutcome>();
    let handlers: StreamHandlers | undefined;
    rewriteMock.mockImplementation((body, h) => {
      if (body.model === "tuturlm") {
        handlers = h;
        return tuturlm.promise;
      }
      return base.promise;
    });
    await readyToRewrite();

    fireEvent.click(screen.getByRole("button", { name: "Rapikan" }));
    expect(rewriteMock).toHaveBeenCalledTimes(1);
    expect(rewriteMock.mock.calls[0]?.[0]).toEqual({ text: "Draf yang kaku.", brief: "", seed: 7, model: "tuturlm" });

    act(() => {
      handlers!.onToken("Hasil ");
      handlers!.onToken("sementara");
    });
    expect(await screen.findByText("Hasil sementara")).toBeInTheDocument();
    expect(rewriteMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      tuturlm.resolve(done("Hasil TuturLM."));
      await tuturlm.promise;
    });
    expect(await screen.findByText("Hasil TuturLM.")).toBeInTheDocument();
    expect(rewriteMock).toHaveBeenCalledTimes(2);
    expect(rewriteMock.mock.calls[1]?.[0]).toEqual({ text: "Draf yang kaku.", brief: "", seed: 7, model: "base" });

    await act(async () => {
      base.resolve(done("Hasil base."));
      await base.promise;
    });
    expect(await screen.findByText("Hasil base.")).toBeInTheDocument();
  });

  it("does not request the base model when the draft is blocked", async () => {
    rewriteMock.mockResolvedValue({ blocked: true, safety: ["kekerasan"] });
    await readyToRewrite();

    fireEvent.click(screen.getByRole("button", { name: "Rapikan" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("kekerasan");
    expect(rewriteMock).toHaveBeenCalledTimes(1);
  });

  it("uses the streamed draft's final text as TuturLM input in write mode", async () => {
    writeMock.mockResolvedValue(done("Draf dari base."));
    rewriteMock.mockImplementation(async (_b, h) => {
      h.onDraftGuard?.(guard);
      return done("Draf yang sudah natural.");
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
    expect(writeMock.mock.calls[0]?.[0]).toEqual({ brief: expectedBrief, seed: 7 });
    expect(rewriteMock.mock.calls[0]?.[0]).toEqual({ text: "Draf dari base.", brief: expectedBrief, seed: 7, model: "tuturlm" });
    expect(screen.queryByText("Draf asli menurut White Circle")).not.toBeInTheDocument();
  });
});
