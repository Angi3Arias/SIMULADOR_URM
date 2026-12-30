/-
  Simulador de Máquina de Registros Ilimitados (URM) en Lean 4
  Basado en el modelo de Nigel Cutland (Computability) y URMsim.
  Los registros y las instrucciones están indexados desde 1 (R1, R2, ...).
-/

namespace URM

/-- Las 4 instrucciones básicas de una URM. -/
inductive Instr where
  | Z (n : Nat)         -- Z(n): pone el registro n en 0
  | S (n : Nat)         -- S(n): suma 1 al registro n
  | T (m n : Nat)       -- T(m, n): copia el registro m en el registro n
  | J (m n q : Nat)     -- J(m, n, q): si R_m = R_n, salta a la instrucción q
  deriving Repr, DecidableEq

/-- Un programa es una lista de instrucciones (numeradas desde 1). -/
abbrev Program := List Instr

/-- Memoria infinita de registros: función de índice de registro a valor natural. -/
abbrev Regs := Nat → Nat

namespace Regs

/-- Todos los registros en 0. -/
def empty : Regs := fun _ => 0

/-- Actualiza el registro `k` con el valor `v`. -/
def set (r : Regs) (k v : Nat) : Regs :=
  fun i => if i == k then v else r i

/-- Inicializa R1, R2, ..., Rk a partir de una lista; el resto queda en 0. -/
def ofList (xs : List Nat) : Regs :=
  fun i =>
    if i == 0 then 0
    else (xs[i - 1]?).getD 0

/-- Devuelve los valores de R1 hasta R_len para inspeccionarlos con `#eval`. -/
def toList (r : Regs) (len : Nat) : List Nat :=
  (List.range len).map (fun i => r (i + 1))

end Regs

/-- Configuración actual de la máquina: contador de programa (pc) y registros. -/
structure Config where
  pc   : Nat
  regs : Regs

/-- Obtiene la instrucción en la posición `pc` (indexada desde 1). -/
def fetch (p : Program) (pc : Nat) : Option Instr :=
  if pc == 0 then none else p[pc - 1]?

/-- Ejecuta un solo paso de la URM. Devuelve `none` si la máquina ya se detuvo. -/
def step (p : Program) (c : Config) : Option Config :=
  match fetch p c.pc with
  | none => none
  | some instr =>
    match instr with
    | .Z n     => some { pc := c.pc + 1, regs := c.regs.set n 0 }
    | .S n     => some { pc := c.pc + 1, regs := c.regs.set n (c.regs n + 1) }
    | .T m n   => some { pc := c.pc + 1, regs := c.regs.set n (c.regs m) }
    | .J m n q =>
      if c.regs m == c.regs n then
        some { pc := q, regs := c.regs }
      else
        some { pc := c.pc + 1, regs := c.regs }

/--
  Ejecuta la máquina hasta que se detenga o se acabe el `fuel` (límite de pasos).
  Devuelve `some finalConfig` si se detuvo, o `none` si agotó los pasos.
-/
def run (p : Program) : Nat → Config → Option Config
  | 0, _ => none
  | fuel + 1, c =>
    match step p c with
    | none       => some c
    | some cNext => run p fuel cNext

/--
  Devuelve la traza paso a paso: lista de `(pc, [R1, R2, ..., R_numRegs])`.
  Útil para depurar programas igual que en el simulador web.
-/
def trace (p : Program) (numRegs : Nat) : Nat → Config → List (Nat × List Nat)
  | 0, c => [(c.pc, c.regs.toList numRegs)]
  | fuel + 1, c =>
    let snap := (c.pc, c.regs.toList numRegs)
    match step p c with
    | none       => [snap]
    | some cNext => snap :: trace p numRegs fuel cNext

/-- Ejecuta un programa con entradas `[R1, R2, ...]` y devuelve el resultado en `R1`. -/
def eval (p : Program) (inputs : List Nat) (fuel : Nat := 1000) : Option Nat :=
  let init : Config := { pc := 1, regs := Regs.ofList inputs }
  (run p fuel init).map (fun c => c.regs 1)

/-! ## Ejemplos -/

/--
  Programa que suma R1 + R2 y deja el resultado en R1 (usa R3 como contador):
  1: J(2, 3, 5)
  2: S(1)
  3: S(3)
  4: J(1, 1, 1)
-/
def addProg : Program :=
  [ .J 2 3 5
  , .S 1
  , .S 3
  , .J 1 1 1
  ]

#eval eval addProg [3, 4]
-- Esperado: some 7

#eval trace addProg 3 20 { pc := 1, regs := Regs.ofList [3, 2] }
-- Muestra (pc, [R1, R2, R3]) en cada paso

/-- Prueba simple por cómputo (reflexividad) de que `addProg` calcula 3 + 4 = 7. -/
theorem add_3_4 : eval addProg [3, 4] 100 = some 7 := rfl

theorem z_clears_r1 : eval [.Z 1] [5] 2 = some 0 := rfl

theorem t_copies_r1_to_r2 : eval [.T 1 2] [3, 0] 2 = some 3 := rfl

theorem infinite_loop_no_fuel : eval [.J 1 1 1] [] 0 = none := rfl

end URM
