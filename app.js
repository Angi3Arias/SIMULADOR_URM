const NUM_REGS = 8;

const EXAMPLES = {
  add: {
    regs: [3, 4],
    code: [
      "J(2, 3, 5)",
      "S(1)",
      "S(3)",
      "J(1, 1, 1)"
    ].join("\n")
  },
  copy: {
    regs: [5, 0],
    code: [
      "Z(2)",
      "J(1, 2, 4)",
      "S(2)",
      "J(1, 1, 2)"
    ].join("\n")
  },
  pred: {
    regs: [4],
    code: [
      "J(1, 2, 7)",
      "S(2)",
      "J(1, 2, 6)",
      "S(3)",
      "J(1, 1, 2)",
      "T(3, 1)"
    ].join("\n")
  },
  mul: {
    regs: [3, 4],
    code: [
      "J(2, 4, 10)",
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
    code: [
      "Z(1)",
      "Z(2)",
      "Z(3)"
    ].join("\n")
  }
};

// Núcleo formal de la URM en Lean 4 (equivalente exacto a URM.lean)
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

const programInput = document.getElementById("program-input");
const lineNumbers = document.getElementById("line-numbers");
const parseError = document.getElementById("parse-error");
const registersGrid = document.getElementById("registers-grid");
const fuelInput = document.getElementById("fuel-input");
const traceRegsInput = document.getElementById("trace-regs-input");
const showTraceCheck = document.getElementById("show-trace-check");
const leanFrameContainer = document.getElementById("lean-frame-container");
const leanStatus = document.getElementById("lean-status");

const btnRunLean = document.getElementById("btn-run-lean");
const btnOpenExternal = document.getElementById("btn-open-external");
const btnCopyLean = document.getElementById("btn-copy-lean");
const btnClearRegs = document.getElementById("btn-clear-regs");
const btnLoadExample = document.getElementById("btn-load-example");
const exampleSelect = document.getElementById("example-select");

const tabBtnWelcome = document.getElementById("tab-btn-welcome");
const tabBtnSimulator = document.getElementById("tab-btn-simulator");
const panelWelcome = document.getElementById("panel-welcome");
const panelSimulator = document.getElementById("panel-simulator");
const simulatorToolbar = document.getElementById("simulator-toolbar");
const btnGoSimulator = document.getElementById("btn-go-simulator");

const regs = new Array(NUM_REGS).fill(0);
let hasLoadedLeanOnce = false;

function switchTab(tab) {
  const isWelcome = tab === "welcome";
  tabBtnWelcome.classList.toggle("active", isWelcome);
  tabBtnWelcome.setAttribute("aria-selected", String(isWelcome));
  tabBtnSimulator.classList.toggle("active", !isWelcome);
  tabBtnSimulator.setAttribute("aria-selected", String(!isWelcome));

  panelWelcome.classList.toggle("hidden", !isWelcome);
  panelSimulator.classList.toggle("hidden", isWelcome);
  simulatorToolbar.classList.toggle("hidden", isWelcome);

  if (!isWelcome && !hasLoadedLeanOnce) {
    hasLoadedLeanOnce = true;
    runInLean4();
  }
}

function buildRegistersUI() {
  registersGrid.innerHTML = "";
  for (let i = 0; i < NUM_REGS; i++) {
    const cell = document.createElement("div");
    cell.className = "reg-cell";

    const label = document.createElement("label");
    label.htmlFor = `reg-${i + 1}`;
    label.textContent = `R${i + 1}`;

    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.id = `reg-${i + 1}`;
    input.value = regs[i];
    input.addEventListener("input", () => {
      regs[i] = Math.max(0, Math.floor(Number(input.value) || 0));
      updateExternalLink();
    });

    cell.appendChild(label);
    cell.appendChild(input);
    registersGrid.appendChild(cell);
  }
}

function refreshRegistersUI() {
  for (let i = 0; i < NUM_REGS; i++) {
    const input = document.getElementById(`reg-${i + 1}`);
    if (input) input.value = regs[i];
  }
}

function updateLineNumbers() {
  const count = Math.max(1, programInput.value.split(/\r?\n/).length);
  let html = "";
  for (let i = 1; i <= count; i++) {
    html += `<div>${i}</div>`;
  }
  lineNumbers.innerHTML = html;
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
      instructions.push(`.Z ${Number(m[1])}`);
    } else if ((m = cleaned.match(/^S\s*\(\s*(\d+)\s*\)$/i))) {
      instructions.push(`.S ${Number(m[1])}`);
    } else if ((m = cleaned.match(/^T\s*\(\s*(\d+)\s*,\s*(\d+)\s*\)$/i))) {
      instructions.push(`.T ${Number(m[1])} ${Number(m[2])}`);
    } else if ((m = cleaned.match(/^J\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i))) {
      instructions.push(`.J ${Number(m[1])} ${Number(m[2])} ${Number(m[3])}`);
    } else {
      return { error: `Error de sintaxis en línea ${idx + 1}: "${lines[idx]}"` };
    }
  }
  return { instructions };
}

function showError(msg) {
  if (msg) {
    parseError.textContent = msg;
    parseError.classList.remove("hidden");
  } else {
    parseError.classList.add("hidden");
  }
}

function getTrimmedInputs() {
  let lastNonZero = regs.length - 1;
  while (lastNonZero > 0 && regs[lastNonZero] === 0) lastNonZero--;
  return regs.slice(0, lastNonZero + 1);
}

function buildFullLeanCode() {
  const parsed = parseProgram(programInput.value);
  if (parsed.error) return { error: parsed.error };

  const fuel = Math.max(1, Math.min(10000, Number(fuelInput.value) || 200));
  const traceRegs = Math.max(1, Math.min(8, Number(traceRegsInput.value) || 4));
  const inputs = getTrimmedInputs();

  const progList = parsed.instructions.length
    ? parsed.instructions.join(", ")
    : "";

  const traceLine = showTraceCheck.checked
    ? `\n-- Traza paso a paso: (pc, [R1..R${traceRegs}])\n#eval URM.trace myProg ${traceRegs} ${fuel} { pc := 1, regs := URM.Regs.ofList [${inputs.join(", ")}] }`
    : "";

  const code = `${LEAN_URM_KERNEL}

-- Programa URM generado desde el simulador
def myProg : URM.Program := [${progList}]

-- Resultado final en R1 (evaluado por el kernel de Lean 4)
#eval URM.eval myProg [${inputs.join(", ")}] ${fuel}${traceLine}
`;

  return { code };
}

function buildLeanWebUrl(code) {
  return `https://live.lean-lang.org/#code=${encodeURIComponent(code)}`;
}

function updateExternalLink() {
  const res = buildFullLeanCode();
  if (res.error) {
    showError(res.error);
    btnOpenExternal.removeAttribute("href");
    return null;
  }
  showError(null);
  const url = buildLeanWebUrl(res.code);
  btnOpenExternal.href = url;
  return { code: res.code, url };
}

function runInLean4() {
  const built = updateExternalLink();
  if (!built) return;

  leanStatus.textContent = "Ejecutando en Lean 4...";
  leanFrameContainer.innerHTML = "";

  const iframe = document.createElement("iframe");
  iframe.title = "Lean 4 Web — Ejecución verificada de URM";
  iframe.src = built.url;
  iframe.allow = "clipboard-read; clipboard-write";
  iframe.addEventListener("load", () => {
    leanStatus.textContent = "Cargado en Lean 4 Web";
  });

  leanFrameContainer.appendChild(iframe);
}

function loadExample(key, autoRun = true) {
  const ex = EXAMPLES[key];
  if (!ex) return;
  regs.fill(0);
  ex.regs.forEach((v, i) => {
    if (i < NUM_REGS) regs[i] = v;
  });
  programInput.value = ex.code;
  refreshRegistersUI();
  updateLineNumbers();
  if (autoRun) {
    hasLoadedLeanOnce = true;
    runInLean4();
  } else {
    updateExternalLink();
  }
}

tabBtnWelcome.addEventListener("click", () => switchTab("welcome"));
tabBtnSimulator.addEventListener("click", () => switchTab("simulator"));
btnGoSimulator.addEventListener("click", () => switchTab("simulator"));

programInput.addEventListener("input", () => {
  updateLineNumbers();
  updateExternalLink();
});
fuelInput.addEventListener("input", updateExternalLink);
traceRegsInput.addEventListener("input", updateExternalLink);
showTraceCheck.addEventListener("change", updateExternalLink);

btnRunLean.addEventListener("click", runInLean4);
btnLoadExample.addEventListener("click", () => {
  switchTab("simulator");
  loadExample(exampleSelect.value, true);
});

btnClearRegs.addEventListener("click", () => {
  regs.fill(0);
  refreshRegistersUI();
  updateExternalLink();
});

btnCopyLean.addEventListener("click", async () => {
  const res = buildFullLeanCode();
  if (res.error) {
    showError(res.error);
    return;
  }
  try {
    await navigator.clipboard.writeText(res.code);
    btnCopyLean.textContent = "¡Copiado!";
    setTimeout(() => (btnCopyLean.textContent = "Copiar .lean"), 1500);
  } catch {
    btnCopyLean.textContent = "Error al copiar";
  }
});

buildRegistersUI();
loadExample("add", false);
switchTab("welcome");
