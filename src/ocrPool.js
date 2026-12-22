// Each worker runs one single-threaded ONNX session. Keep just one line in
// flight per session and write results to their original positions.
export function ceiling(mode, cores = 4, memory = 4) {
  if (mode === "eco" || memory <= 2) return 1;
  const fast = mode === "fast";
  return Math.max(
    1,
    Math.min(
      fast ? 6 : 4,
      memory < 4 ? 2 : memory < 8 ? 4 : 6,
      fast ? cores - 1 : Math.floor(cores / 2),
    ),
  );
}
export function request(worker, message, transfer = []) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => fail("زمان پاسخ موتور تشخیص متن تمام شد."),
      45000,
    );
    function fail(msg) {
      clearTimeout(timeout);
      reject(Error(msg));
    }
    worker.onerror = (e) => fail(e.message || "بارگذاری مدل ناموفق بود");
    worker.onmessage = ({ data }) => {
      clearTimeout(timeout);
      if (data?.err) fail(data.err);
      else resolve(data);
    };
    try {
      worker.postMessage(message, transfer);
    } catch (e) {
      fail(e.message);
    }
  });
}
export class Pool {
  constructor(mode) {
    this.cap = ceiling(
      mode,
      navigator.hardwareConcurrency,
      navigator.deviceMemory,
    );
    this.workers = [];
    this.mode = mode;
    this.reset();
  }
  reset() {
    this.count = 0;
    this.pixels = 0;
    this.ms = 0;
  }
  async init() {
    const [model, wasm] = await Promise.all(
      ["v10.onnx", "ort-wasm-simd-threaded.wasm"].map(async (n) => {
        const res = await fetch("/ocr/" + n);
        if (!res.ok) throw Error("بارگذاری مدل ناموفق بود");
        return new Uint8Array(await res.arrayBuffer());
      }),
    );
    this.assets = { model, wasm };
    await this.grow(1);
  }
  async grow(n) {
    while (this.workers.length < n) {
      let worker;
      try {
        worker = new Worker("/ocr/worker.js");
        await request(worker, this.assets);
        this.workers.push(worker);
      } catch (e) {
        worker?.terminate();
        if (!this.workers.length) throw e;
        this.cap = this.workers.length;
        break;
      }
    }
    if (this.workers.length >= this.cap) this.assets = null;
  }
  shrink(n) {
    this.cap = n;
    this.assets = null;
    this.workers.splice(n).forEach((w) => w.terminate());
  }
  async run(rows, make, progress) {
    let next = 0,
      done = 0;
    while (next < rows.length) {
      const n = this.workers.length;
      const testing = n < this.cap || !!this.prev;
      const end = Math.min(
        rows.length,
        next + (testing ? Math.max(5, 5 * n) - this.count : rows.length),
      );
      const start = performance.now();
      const execute = async (worker) => {
        while (next < end) {
          const index = next++,
            { img, w } = make(index);
          rows[index].text = await request(worker, { img, w }, [img.buffer]);
          this.pixels += w;
          this.count++;
          progress(++done, n);
        }
      };
      const states = await Promise.allSettled(this.workers.map(execute));
      const error = states.find((r) => r.status === "rejected");
      if (error) {
        if (n === 1) throw error.reason;
        this.shrink(0);
        this.cap = 1;
        this.prev = null;
        this.reset();
        await this.init();
        return this.run(rows, make, progress);
      }
      this.ms += performance.now() - start;
      if (testing && this.count >= 5 * n) {
        const speed = this.pixels / Math.max(1, this.ms);
        if (
          this.mode !== "fast" &&
          this.prev &&
          speed < this.prev.speed * 1.12
        ) {
          this.shrink(this.prev.n);
          this.prev = null;
        } else if (n === this.cap) {
          this.prev = null;
        } else {
          this.prev = { n, speed };
          await this.grow(Math.min(this.cap, n * 2));
        }
        this.reset();
      }
    }
  }
}
