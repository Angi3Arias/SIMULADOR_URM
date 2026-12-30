const NUM_REGS = 8;
const DEFAULT_FUEL = 200;

const EXAMPLES = {
  add: {
    regs: [3, 4],
    code: ["J(2, 3, 5)", "S(1)", "S(3)", "J(1, 1, 1)"].join("\n")
  },
  copy: {
    regs: [5, 0],
    code: ["Z(2)", "J(1, 2, 5)", "S(2)", "J(1, 1, 2)"].join("\n")
  },
  pred: {
    regs: [4],
    code: ["J(1, 2, 7)", "S(2)", "J(1, 2, 6)", "S(3)", "J(1, 1, 2)", "T(3, 1)"].join("\n")
  },
  mul: {
    regs: [3, 4],
    code: [
      "J(2, 4, 9)",
      "Z(5)",
      "J(1, 5, 7)",
      "S(3)",
      "S(5)",
      "J(1, 1, 3)",
      "S(4)",
      "J(1, 1, 1)",
      "T(3, 1)"
    ].join("\n")
  },
  clear: {
    regs: [9, 8, 7],
    code: ["Z(1)", "Z(2)", "Z(3)"].join("\n")
  }
};

const LEAN_URM_KERNEL = `namespace URM

inductive Instr where
  | Z (n : Nat)
  | S (n : Nat)
  | T (m n : Nat)
  | J (m n q : Nat)
  deriving Repr, DecidableEq

abbrev Program := List Instr
abbrev Regs := Nat → Nat

def Regs.set (r : Regs) (k v : Nat) : Regs :=
  fun i => if i == k then v else r i

def Regs.ofList (xs : List Nat) : Regs :=
  fun i => if i == 0 then 0 else (xs[i - 1]?).getD 0

def Regs.toList (r : Regs) (len : Nat) : List Nat :=
  (List.range len).map (fun i => r (i + 1))

structure Config where
  pc : Nat
  regs : Regs

def fetch (p : Program) (pc : Nat) : Option Instr :=
  if pc == 0 then none else p[pc - 1]?

def step (p : Program) (c : Config) : Option Config :=
  match fetch p c.pc with
  | none => none
  | some (.Z n) => some { pc := c.pc + 1, regs := c.regs.set n 0 }
  | some (.S n) => some { pc := c.pc + 1, regs := c.regs.set n (c.regs n + 1) }
  | some (.T m n) => some { pc := c.pc + 1, regs := c.regs.set n (c.regs m) }
  | some (.J m n q) =>
    if c.regs m == c.regs n then
      some { pc := q, regs := c.regs }
    else
      some { pc := c.pc + 1, regs := c.regs }

def run (p : Program) : Nat → Config → Option Config
  | 0, _ => none
  | f + 1, c =>
    match step p c with
    | none => some c
    | some c' => run p f c'

def trace (p : Program) (k : Nat) : Nat → Config → List (Nat × List Nat)
  | 0, c => [(c.pc, c.regs.toList k)]
  | f + 1, c =>
    let snap := (c.pc, c.regs.toList k)
    match step p c with
    | none => [snap]
    | some c' => snap :: trace p k f c'

def eval (p : Program) (xs : List Nat) (fuel : Nat := 200) : Option Nat :=
  (run p fuel { pc := 1, regs := Regs.ofList xs }).map (fun c => c.regs 1)

end URM`;

// Elementos DOM
const tabBtnWelcome = document.getElementById("tab-btn-welcome");
const tabBtnSimulator = document.getElementById("tab-btn-simulator");
const panelWelcome = document.getElementById("panel-welcome");
const panelSimulator = document.getElementById("panel-simulator");
const btnGoSimulator = document.getElementById("btn-go-simulator");
const btnGoSimulatorBottom = document.getElementById("btn-go-simulator-bottom");
const wtabGuide = document.getElementById("wtab-guide");
const wtabEngine = document.getElementById("wtab-engine");
const wviewGuide = document.getElementById("wview-guide");
const wviewEngine = document.getElementById("wview-engine");
const btnGoEngine = document.getElementById("btn-go-engine");
const btnBackGuide = document.getElementById("btn-back-guide");

const subtabTranslation = document.getElementById("subtab-translation");
const subtabKernel = document.getElementById("subtab-kernel");
const viewTranslation = document.getElementById("view-translation");
const viewKernel = document.getElementById("view-kernel");

const programInput = document.getElementById("program-input");
const lineNumbers = document.getElementById("line-numbers");
const parseError = document.getElementById("parse-error");
const registersGrid = document.getElementById("registers-grid");
const leanLinesEl = document.getElementById("lean-lines");
const leanStepFormula = document.getElementById("lean-step-formula");
const leanEvalPreview = document.getElementById("lean-eval-preview");
const leanTheoremPreview = document.getElementById("lean-theorem-preview");
const leanFrameContainer = document.getElementById("lean-frame-container");

const pcDisplay = document.getElementById("pc-display");
const stepDisplay = document.getElementById("step-display");
const runStatus = document.getElementById("run-status");

const btnStep = document.getElementById("btn-step");
const btnAuto = document.getElementById("btn-auto");
const btnReset = document.getElementById("btn-reset");
const btnClearRegs = document.getElementById("btn-clear-regs");
const btnCopyLean = document.getElementById("btn-copy-lean");
const btnOpenExternal = document.getElementById("btn-open-external");
const btnVerifyInKernel = document.getElementById("btn-verify-in-kernel");
const btnReloadKernel = document.getElementById("btn-reload-kernel");
const btnLoadExample = document.getElementById("btn-load-example");
const exampleSelect = document.getElementById("example-select");

// Estado de la máquina (refleja 1-a-1 la semántica de URM.step en Lean 4)
let initialRegs = new Array(NUM_REGS).fill(0);
let currentRegs = new Array(NUM_REGS).fill(0);
let pc = 1;
let steps = 0;
let autoTimer = null;
let changedReg = null;
let changedDelta = "";
let readRegs = [];

function getReg(arr, n) {
  return n >= 1 && n <= arr.length ? arr[n - 1] : 0;
}

function setReg(arr, n, val) {
  if (n >= 1 && n <= arr.length) {
    arr[n - 1] = Math.max(0, Math.floor(Number(val) || 0));
  }
}

function getTrimmedInputs(arr) {
  let last = arr.length - 1;
  while (last > 0 && arr[last] === 0) last--;
  return arr.slice(0, last + 1);
}

function parseProgram(text) {
  const lines = text.split(/\r?\n/);
  const instructions = [];

  for (let idx = 0; idx < lines.length; idx++) {
    const raw = lines[idx].split("//")[0].split("--")[0].trim();
    if (!raw) continue;
    const cleaned = raw.replace(/^\d+\s*[:.)]\s*/, "");

    let m;
    if ((m = cleaned.match(/^Z\s*\(\s*(\d+)\s*\)$/i))) {
      const n = Number(m[1]);
      if (n === 0) {
        return { error: `Error de sintaxis en línea ${idx + 1}: registro 0 no válido en "${lines[idx]}"` };
      }
      instructions.push({ op: "Z", n, lean: `.Z ${n}`, effect: `regs.set ${n} 0` });
    } else if ((m = cleaned.match(/^S\s*\(\s*(\d+)\s*\)$/i))) {
      const n = Number(m[1]);
      if (n === 0) {
        return { error: `Error de sintaxis en línea ${idx + 1}: registro 0 no válido en "${lines[idx]}"` };
      }
      instructions.push({ op: "S", n, lean: `.S ${n}`, effect: `regs.set ${n} (regs ${n} + 1)` });
    } else if ((m = cleaned.match(/^T\s*\(\s*(\d+)\s*,\s*(\d+)\s*\)$/i))) {
      const a = Number(m[1]);
      const b = Number(m[2]);
      if (a === 0 || b === 0) {
        return { error: `Error de sintaxis en línea ${idx + 1}: registro 0 no válido en "${lines[idx]}"` };
      }
      instructions.push({ op: "T", m: a, n: b, lean: `.T ${a} ${b}`, effect: `regs.set ${b} (regs ${a})` });
    } else if ((m = cleaned.match(/^J\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i))) {
      const a = Number(m[1]);
      const b = Number(m[2]);
      const q = Number(m[3]);
      if (a === 0 || b === 0 || q === 0) {
        return { error: `Error de sintaxis en línea ${idx + 1}: registro 0 no válido en "${lines[idx]}"` };
      }
      instructions.push({ op: "J", m: a, n: b, q, lean: `.J ${a} ${b} ${q}`, effect: `if regs ${a} == regs ${b} then pc := ${q}` });
    } else {
      return { error: `Error de sintaxis en línea ${idx + 1}: «${lines[idx]}»` };
    }
  }
  return { instructions };
}

function showError(msg) {
  if (msg) {
    parseError.textContent = "⚠ " + msg;
    parseError.classList.remove("hidden");
    setControlsEnabled(false);
    setBadge("syntax-error");
  } else {
    const hadError = !parseError.classList.contains("hidden") || runStatus.classList.contains("syntax-error");
    parseError.classList.add("hidden");
    setControlsEnabled(true);
    if (hadError) {
      setBadge("ready");
    }
  }
}

function buildRegistersUI() {
  registersGrid.innerHTML = "";
  for (let i = 1; i <= NUM_REGS; i++) {
    const cell = document.createElement("div");
    cell.className = "reg-cell";
    cell.id = `reg-cell-${i}`;

    const top = document.createElement("div");
    top.className = "reg-top";

    const label = document.createElement("label");
    label.htmlFor = `reg-${i}`;
    label.textContent = `R${i}`;

    const delta = document.createElement("span");
    delta.className = "reg-delta";
    delta.id = `reg-delta-${i}`;

    top.appendChild(label);
    top.appendChild(delta);

    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.id = `reg-${i}`;
    input.value = getReg(currentRegs, i);
    input.addEventListener("input", () => {
      const v = Math.max(0, Math.floor(Number(input.value) || 0));
      setReg(currentRegs, i, v);
      if (steps === 0) setReg(initialRegs, i, v);
      changedReg = null;
      changedDelta = "";
      readRegs = [];
      renderSync();
    });

    cell.appendChild(top);
    cell.appendChild(input);
    registersGrid.appendChild(cell);
  }
}

function setControlsEnabled(enabled) {
  btnStep.disabled = !enabled;
  btnAuto.disabled = !enabled;
}

function setBadge(state) {
  const labels = {
    ready:          "Listo",
    running:        "Ejecutando",
    halted:         "Detenido",
    "fuel-limit":   "Límite alcanzado",
    "syntax-error": "Error de sintaxis"
  };
  const titles = {
    "fuel-limit": "posible ciclo infinito"
  };
  const ALL_STATES = ["ready", "running", "halted", "fuel-limit", "syntax-error"];
  runStatus.classList.remove(...ALL_STATES);
  runStatus.classList.add(state);
  runStatus.textContent = labels[state] ?? state;
  runStatus.title       = titles[state] ?? "";
  runStatus.setAttribute("aria-label",
    titles[state] ? `${labels[state]} — ${titles[state]}` : labels[state]);
}

function renderRegisters() {
  for (let i = 1; i <= NUM_REGS; i++) {
    const input = document.getElementById(`reg-${i}`);
    const cell = document.getElementById(`reg-cell-${i}`);
    const delta = document.getElementById(`reg-delta-${i}`);
    if (input) input.value = getReg(currentRegs, i);
    if (cell) {
      cell.classList.toggle("changed", changedReg === i);
      cell.classList.toggle("read-highlight", changedReg !== i && readRegs.includes(i));
    }
    if (delta) {
      delta.textContent = changedReg === i ? changedDelta : "";
    }
  }
  pcDisplay.textContent = pc;
  stepDisplay.textContent = steps;
}

function renderLineNumbers() {
  const count = Math.max(1, programInput.value.split(/\r?\n/).length);
  let html = "";
  for (let i = 1; i <= count; i++) {
    const cls = i === pc ? ' class="active-line"' : "";
    html += `<div${cls}>${i}</div>`;
  }
  lineNumbers.innerHTML = html;
}

// Evalúa rápidamente para previsualizar el teorema verificable en Lean 4
function previewResult(instructions, inputs, fuel = DEFAULT_FUEL) {
  const mem = new Map();
  inputs.forEach((v, i) => mem.set(i + 1, v));
  let curPc = 1;
  for (let f = 0; f < fuel; f++) {
    if (curPc < 1 || curPc > instructions.length) {
      return { halted: true, value: mem.get(1) || 0 };
    }
    const ins = instructions[curPc - 1];
    if (ins.op === "Z") {
      mem.set(ins.n, 0);
      curPc += 1;
    } else if (ins.op === "S") {
      mem.set(ins.n, (mem.get(ins.n) || 0) + 1);
      curPc += 1;
    } else if (ins.op === "T") {
      mem.set(ins.n, mem.get(ins.m) || 0);
      curPc += 1;
    } else if (ins.op === "J") {
      curPc = (mem.get(ins.m) || 0) === (mem.get(ins.n) || 0) ? ins.q : curPc + 1;
    }
  }
  return { halted: false, value: null };
}

function buildFullLeanCode() {
  const parsed = parseProgram(programInput.value);
  if (parsed.error) return { error: parsed.error };

  const inputs = getTrimmedInputs(initialRegs);
  const progList = parsed.instructions.map((i) => i.lean).join(", ");
  const prev = previewResult(parsed.instructions, inputs, DEFAULT_FUEL);

  const theoremLine = prev.halted
    ? `\n-- Verificación formal por el kernel de Lean 4:\ntheorem verificado : URM.eval myProg [${inputs.join(", ")}] ${DEFAULT_FUEL} = some ${prev.value} := rfl`
    : "";

  const code = `${LEAN_URM_KERNEL}

-- Programa URM traducido automáticamente
def myProg : URM.Program := [${progList}]

-- Resultado final en R1
#eval URM.eval myProg [${inputs.join(", ")}] ${DEFAULT_FUEL}

-- Traza paso a paso: (pc, [R1..R4])
#eval URM.trace myProg 4 ${DEFAULT_FUEL} { pc := 1, regs := URM.Regs.ofList [${inputs.join(", ")}] }${theoremLine}
`;
  return { code, parsed, inputs, prev };
}

function renderLeanTranslation() {
  const built = buildFullLeanCode();
  if (built.error) {
    showError(built.error);
    leanLinesEl.innerHTML = "";
    btnOpenExternal.removeAttribute("href");
    return null;
  }
  showError(null);

  const { instructions } = built.parsed;
  leanLinesEl.innerHTML = "";

  instructions.forEach((ins, idx) => {
    const lineNum = idx + 1;
    const row = document.createElement("div");
    row.className = "lean-line" + (lineNum === pc ? " active" : "");
    const comma = idx < instructions.length - 1 ? "," : "";
    row.innerHTML = `
      <div>
        <span class="ln-idx">${lineNum}</span>
        <span class="ln-code">${ins.lean}${comma}</span>
      </div>
      <span class="ln-effect">${ins.effect}</span>
    `;
    leanLinesEl.appendChild(row);
  });

  const inputsStr = `[${built.inputs.join(", ")}]`;
  leanEvalPreview.textContent = `#eval URM.eval myProg ${inputsStr} ${DEFAULT_FUEL}`;
  leanTheoremPreview.textContent = built.prev.halted
    ? `theorem verificado : URM.eval myProg ${inputsStr} ${DEFAULT_FUEL} = some ${built.prev.value} := rfl`
    : `-- No se detiene dentro de ${DEFAULT_FUEL} pasos`;

  const url = `https://live.lean-lang.org/#code=${encodeURIComponent(built.code)}`;
  btnOpenExternal.href = url;
  return { code: built.code, url, instructions };
}

function renderSync() {
  renderRegisters();
  renderLineNumbers();
  const built = renderLeanTranslation();
  if (steps === 0 && built) {
    const inputs = getTrimmedInputs(initialRegs);
    leanStepFormula.textContent = `Config inicial → { pc := 1, regs := Regs.ofList [${inputs.join(", ")}] }`;
  }
}

function stepOnce() {
  const parsed = parseProgram(programInput.value);
  if (parsed.error) {
    showError(parsed.error);
    stopAuto();
    return false;
  }
  showError(null);

  const prog = parsed.instructions;
  if (pc < 1 || pc > prog.length) {
    setBadge("halted");
    leanStepFormula.textContent = `fetch myProg ${pc} = none  ⇒  Máquina detenida (resultado R1 = ${getReg(currentRegs, 1)})`;
    stopAuto();
    return false;
  }

  const ins = prog[pc - 1];
  const prevPc = pc;
  changedReg = null;
  changedDelta = "";
  readRegs = [];

  if (ins.op === "Z") {
    const oldVal = getReg(currentRegs, ins.n);
    setReg(currentRegs, ins.n, 0);
    changedReg = ins.n;
    changedDelta = `${oldVal} → 0`;
    pc += 1;
    leanStepFormula.textContent = `PC ${prevPc} · .Z ${ins.n}  ⇒  regs.set ${ins.n} 0  (R${ins.n}: ${oldVal} → 0, pc := ${pc})`;
  } else if (ins.op === "S") {
    const oldVal = getReg(currentRegs, ins.n);
    const newVal = oldVal + 1;
    setReg(currentRegs, ins.n, newVal);
    changedReg = ins.n;
    changedDelta = `${oldVal} → ${newVal}`;
    pc += 1;
    leanStepFormula.textContent = `PC ${prevPc} · .S ${ins.n}  ⇒  regs.set ${ins.n} (${oldVal} + 1)  (R${ins.n}: ${oldVal} → ${newVal}, pc := ${pc})`;
  } else if (ins.op === "T") {
    const srcVal = getReg(currentRegs, ins.m);
    const oldVal = getReg(currentRegs, ins.n);
    setReg(currentRegs, ins.n, srcVal);
    readRegs = [ins.m];
    changedReg = ins.n;
    changedDelta = `${oldVal} → ${srcVal}`;
    pc += 1;
    leanStepFormula.textContent = `PC ${prevPc} · .T ${ins.m} ${ins.n}  ⇒  regs.set ${ins.n} (regs ${ins.m})  (R${ins.n} ← R${ins.m} = ${srcVal}, pc := ${pc})`;
  } else if (ins.op === "J") {
    const vm = getReg(currentRegs, ins.m);
    const vn = getReg(currentRegs, ins.n);
    readRegs = [ins.m, ins.n];
    const eq = vm === vn;
    pc = eq ? ins.q : pc + 1;
    leanStepFormula.textContent = `PC ${prevPc} · .J ${ins.m} ${ins.n} ${ins.q}  ⇒  R${ins.m}(${vm}) == R${ins.n}(${vn}) es ${eq}  ⇒  pc := ${pc}`;
  }

  steps += 1;
  let shouldContinue = true;
  if (pc < 1 || pc > prog.length) {
    setBadge("halted");
    stopAuto();
    shouldContinue = false;
  } else if (steps >= DEFAULT_FUEL) {
    setBadge("fuel-limit");
    leanStepFormula.textContent = `Límite alcanzado (${DEFAULT_FUEL} pasos) — posible ciclo infinito en pc := ${pc}`;
    stopAuto();
    shouldContinue = false;
  } else {
    setBadge("running");
  }

  renderSync();
  return shouldContinue;
}

function stopAuto() {
  if (autoTimer) {
    clearInterval(autoTimer);
    autoTimer = null;
  }
  btnAuto.textContent = "▶ Auto";
}

function toggleAuto() {
  if (autoTimer) {
    stopAuto();
    return;
  }
  btnAuto.textContent = "⏸ Pausar";
  autoTimer = setInterval(() => {
    if (!stepOnce()) stopAuto();
  }, 450);
}

function resetMachine() {
  stopAuto();
  currentRegs = [...initialRegs];
  pc = 1;
  steps = 0;
  changedReg = null;
  changedDelta = "";
  readRegs = [];
  setBadge("ready");
  setControlsEnabled(true);
  renderSync();
}

function loadKernelIframe() {
  const built = renderLeanTranslation();
  if (!built) return;
  leanFrameContainer.innerHTML = "";
  const iframe = document.createElement("iframe");
  iframe.title = "Kernel real de Lean 4";
  iframe.src = built.url;
  iframe.allow = "clipboard-read; clipboard-write";
  leanFrameContainer.appendChild(iframe);
}

// Navegación principal y subpestañas
function switchTab(tab) {
  const isWelcome = tab === "welcome";
  tabBtnWelcome.classList.toggle("active", isWelcome);
  tabBtnWelcome.setAttribute("aria-selected", String(isWelcome));
  tabBtnSimulator.classList.toggle("active", !isWelcome);
  tabBtnSimulator.setAttribute("aria-selected", String(!isWelcome));
  panelWelcome.classList.toggle("hidden", !isWelcome);
  panelSimulator.classList.toggle("hidden", isWelcome);
  if (isWelcome) stopAuto();
}

function switchSubtab(view) {
  const isTrans = view === "translation";
  subtabTranslation.classList.toggle("active", isTrans);
  subtabTranslation.setAttribute("aria-selected", String(isTrans));
  subtabKernel.classList.toggle("active", !isTrans);
  subtabKernel.setAttribute("aria-selected", String(!isTrans));
  viewTranslation.classList.toggle("hidden", !isTrans);
  viewKernel.classList.toggle("hidden", isTrans);
  if (!isTrans) loadKernelIframe();
}

function loadExample(key) {
  const ex = EXAMPLES[key];
  if (!ex) return;
  initialRegs = new Array(NUM_REGS).fill(0);
  ex.regs.forEach((v, i) => {
    if (i < NUM_REGS) initialRegs[i] = v;
  });
  programInput.value = ex.code;
  resetMachine();
}

function switchWelcomeSection(section) {
  const isGuide = section === "guide";
  wtabGuide.classList.toggle("active", isGuide);
  wtabGuide.setAttribute("aria-selected", String(isGuide));
  wtabEngine.classList.toggle("active", !isGuide);
  wtabEngine.setAttribute("aria-selected", String(!isGuide));
  wviewGuide.classList.toggle("hidden", !isGuide);
  wviewEngine.classList.toggle("hidden", isGuide);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// Eventos
tabBtnWelcome.addEventListener("click", () => switchTab("welcome"));
tabBtnSimulator.addEventListener("click", () => switchTab("simulator"));
wtabGuide.addEventListener("click", () => switchWelcomeSection("guide"));
wtabEngine.addEventListener("click", () => switchWelcomeSection("engine"));
btnGoEngine.addEventListener("click", () => switchWelcomeSection("engine"));
btnBackGuide.addEventListener("click", () => switchWelcomeSection("guide"));
btnGoSimulator.addEventListener("click", () => switchTab("simulator"));
if (btnGoSimulatorBottom) {
  btnGoSimulatorBottom.addEventListener("click", () => {
    switchTab("simulator");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

subtabTranslation.addEventListener("click", () => switchSubtab("translation"));
subtabKernel.addEventListener("click", () => switchSubtab("kernel"));
btnVerifyInKernel.addEventListener("click", () => switchSubtab("kernel"));
btnReloadKernel.addEventListener("click", loadKernelIframe);

btnStep.addEventListener("click", stepOnce);
btnAuto.addEventListener("click", toggleAuto);
btnReset.addEventListener("click", resetMachine);

btnClearRegs.addEventListener("click", () => {
  initialRegs = new Array(NUM_REGS).fill(0);
  resetMachine();
});

btnLoadExample.addEventListener("click", () => loadExample(exampleSelect.value));

programInput.addEventListener("input", () => {
  resetMachine();
});

btnCopyLean.addEventListener("click", async () => {
  const built = buildFullLeanCode();
  if (built.error) {
    showError(built.error);
    return;
  }
  try {
    await navigator.clipboard.writeText(built.code);
    btnCopyLean.textContent = "¡Copiado!";
    setTimeout(() => (btnCopyLean.textContent = "Copiar .lean"), 1500);
  } catch {
    btnCopyLean.textContent = "Error";
  }
});

buildRegistersUI();
loadExample("add");
switchTab("welcome");
