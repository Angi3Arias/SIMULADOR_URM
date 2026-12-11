const NUM_REGS = 12;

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

const programInput = document.getElementById("program-input");
const lineNumbers = document.getElementById("line-numbers");
const parseError = document.getElementById("parse-error");
const registersGrid = document.getElementById("registers-grid");
const traceBox = document.getElementById("trace-box");
const leanOutput = document.getElementById("lean-output");

const statusText = document.getElementById("status-text");
const pcText = document.getElementById("pc-text");
const stepsText = document.getElementById("steps-text");

const btnStep = document.getElementById("btn-step");
const btnRun = document.getElementById("btn-run");
const btnPause = document.getElementById("btn-pause");
const btnReset = document.getElementById("btn-reset");
const btnClearRegs = document.getElementById("btn-clear-regs");
const btnClearTrace = document.getElementById("btn-clear-trace");
const btnCopyLean = document.getElementById("btn-copy-lean");
const btnLoadExample = document.getElementById("btn-load-example");
const exampleSelect = document.getElementById("example-select");
const speedRange = document.getElementById("speed-range");

let regs = new Map();
let pc = 1;
let steps = 0;
let timer = null;
let lastChangedReg = null;

function getReg(n) {
  return regs.get(n) || 0;
}

function setReg(n, val) {
  regs.set(n, Math.max(0, Math.floor(Number(val) || 0)));
}

function buildRegistersUI() {
  registersGrid.innerHTML = "";
  for (let i = 1; i <= NUM_REGS; i++) {
    const cell = document.createElement("div");
    cell.className = "reg-cell";
    cell.id = `reg-cell-${i}`;

    const label = document.createElement("label");
    label.htmlFor = `reg-${i}`;
    label.textContent = `R${i}`;

    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.id = `reg-${i}`;
    input.value = getReg(i);
    input.addEventListener("input", () => {
      setReg(i, input.value);
      updateLeanExport();
    });

    cell.appendChild(label);
    cell.appendChild(input);
    registersGrid.appendChild(cell);
  }
}

function refreshRegistersUI() {
  for (let i = 1; i <= NUM_REGS; i++) {
    const input = document.getElementById(`reg-${i}`);
    const cell = document.getElementById(`reg-cell-${i}`);
    if (input) input.value = getReg(i);
    if (cell) {
      cell.classList.toggle("changed", lastChangedReg === i);
    }
  }
}

function parseProgram(text) {
  const lines = text.split(/\r?\n/);
  const instructions = [];

  for (let idx = 0; idx < lines.length; idx++) {
    const raw = lines[idx].split("//")[0].split("--")[0].trim();
    if (!raw) continue;

    // Permite numeración opcional tipo "1: S(1)" o "1. S(1)"
    const cleaned = raw.replace(/^\d+\s*[:.)]\s*/, "");

    let m;
    if ((m = cleaned.match(/^Z\s*\(\s*(\d+)\s*\)$/i))) {
      instructions.push({ op: "Z", n: Number(m[1]), text: `Z(${m[1]})` });
    } else if ((m = cleaned.match(/^S\s*\(\s*(\d+)\s*\)$/i))) {
      instructions.push({ op: "S", n: Number(m[1]), text: `S(${m[1]})` });
    } else if ((m = cleaned.match(/^T\s*\(\s*(\d+)\s*,\s*(\d+)\s*\)$/i))) {
      instructions.push({ op: "T", m: Number(m[1]), n: Number(m[2]), text: `T(${m[1]}, ${m[2]})` });
    } else if ((m = cleaned.match(/^J\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i))) {
      instructions.push({ op: "J", m: Number(m[1]), n: Number(m[2]), q: Number(m[3]), text: `J(${m[1]}, ${m[2]}, ${m[3]})` });
    } else {
      return { error: `Error de sintaxis en la línea ${idx + 1}: "${lines[idx]}"` };
    }
  }

  return { instructions };
}

function updateLineNumbers() {
  const count = Math.max(1, programInput.value.split(/\r?\n/).length);
  let html = "";
  for (let i = 1; i <= count; i++) {
    const cls = i === pc ? ' class="active-line"' : "";
    html += `<div${cls}>${i}</div>`;
  }
  lineNumbers.innerHTML = html;
}

function updateLeanExport() {
  const parsed = parseProgram(programInput.value);
  if (parsed.error) {
    leanOutput.textContent = `-- ${parsed.error}`;
    return;
  }
  const body = parsed.instructions.map((ins) => {
    if (ins.op === "Z") return `  .Z ${ins.n}`;
    if (ins.op === "S") return `  .S ${ins.n}`;
    if (ins.op === "T") return `  .T ${ins.m} ${ins.n}`;
    return `  .J ${ins.m} ${ins.n} ${ins.q}`;
  });
  const initRegs = [];
  for (let i = 1; i <= 4; i++) initRegs.push(getReg(i));
  leanOutput.textContent =
`def myProg : URM.Program := [
${body.join(",\n")}
]

#eval URM.eval myProg [${initRegs.join(", ")}]`;
}

function appendTrace(line) {
  const div = document.createElement("div");
  div.textContent = line;
  traceBox.appendChild(div);
  traceBox.scrollTop = traceBox.scrollHeight;
}

function showError(msg) {
  if (msg) {
    parseError.textContent = msg;
    parseError.classList.remove("hidden");
  } else {
    parseError.classList.add("hidden");
  }
}

function stepOnce() {
  const parsed = parseProgram(programInput.value);
  if (parsed.error) {
    showError(parsed.error);
    pauseRun();
    return false;
  }
  showError(null);

  const prog = parsed.instructions;
  if (pc < 1 || pc > prog.length) {
    statusText.textContent = `Detenido (R1 = ${getReg(1)})`;
    pauseRun();
    return false;
  }

  const instr = prog[pc - 1];
  const prevPc = pc;
  lastChangedReg = null;

  if (instr.op === "Z") {
    setReg(instr.n, 0);
    lastChangedReg = instr.n;
    pc += 1;
  } else if (instr.op === "S") {
    setReg(instr.n, getReg(instr.n) + 1);
    lastChangedReg = instr.n;
    pc += 1;
  } else if (instr.op === "T") {
    setReg(instr.n, getReg(instr.m));
    lastChangedReg = instr.n;
    pc += 1;
  } else if (instr.op === "J") {
    if (getReg(instr.m) === getReg(instr.n)) {
      pc = instr.q;
    } else {
      pc += 1;
    }
  }

  steps += 1;
  pcText.textContent = pc;
  stepsText.textContent = steps;
  refreshRegistersUI();
  updateLineNumbers();

  const snapshot = [1, 2, 3, 4].map((i) => `R${i}=${getReg(i)}`).join(" ");
  appendTrace(`#${steps} [PC=${prevPc}] ${instr.text}  →  ${snapshot}`);

  if (pc < 1 || pc > prog.length) {
    statusText.textContent = `Detenido (R1 = ${getReg(1)})`;
    pauseRun();
    return false;
  }

  statusText.textContent = "Ejecutando...";
  return true;
}

function startRun() {
  if (timer) return;
  btnRun.disabled = true;
  btnPause.disabled = false;
  const delay = Math.max(10, 610 - Number(speedRange.value));
  timer = setInterval(() => {
    if (!stepOnce()) pauseRun();
  }, delay);
}

function pauseRun() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  btnRun.disabled = false;
  btnPause.disabled = true;
}

function resetMachine() {
  pauseRun();
  pc = 1;
  steps = 0;
  lastChangedReg = null;
  pcText.textContent = pc;
  stepsText.textContent = steps;
  statusText.textContent = "Listo";
  traceBox.innerHTML = "";
  refreshRegistersUI();
  updateLineNumbers();
}

function loadExample(key) {
  const ex = EXAMPLES[key];
  if (!ex) return;
  regs.clear();
  ex.regs.forEach((v, i) => setReg(i + 1, v));
  programInput.value = ex.code;
  resetMachine();
  updateLeanExport();
}

programInput.addEventListener("input", () => {
  updateLineNumbers();
  updateLeanExport();
});

btnStep.addEventListener("click", stepOnce);
btnRun.addEventListener("click", startRun);
btnPause.addEventListener("click", pauseRun);
btnReset.addEventListener("click", resetMachine);

btnClearRegs.addEventListener("click", () => {
  regs.clear();
  lastChangedReg = null;
  refreshRegistersUI();
  updateLeanExport();
});

btnClearTrace.addEventListener("click", () => {
  traceBox.innerHTML = "";
});

btnLoadExample.addEventListener("click", () => {
  loadExample(exampleSelect.value);
});

btnCopyLean.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(leanOutput.textContent);
    btnCopyLean.textContent = "¡Copiado!";
    setTimeout(() => (btnCopyLean.textContent = "Copiar código Lean"), 1500);
  } catch {
    btnCopyLean.textContent = "Error al copiar";
  }
});

buildRegistersUI();
loadExample("add");
