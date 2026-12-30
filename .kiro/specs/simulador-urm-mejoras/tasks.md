# Implementation Plan

## Overview

Las tareas implementan las mejoras en cuatro archivos (`style.css`, `app.js`, `index.html`, `URM.lean`) en orden de dependencia: primero las variables y clases CSS, luego las funciones auxiliares de JS, luego el parser y la lógica de ejecución, después el checkpoint de integración, las pruebas Lean 4 en paralelo con el CSS, y finalmente la verificación visual.

## Tasks

- [x] 1. Añadir variables CSS nuevas en `:root` y clases de badge en `style.css`
  - [x] 1.1. Añadir `--warn-text: #854d0e;` y `--fuel-limit-bg: #fef9c3;` a la sección `:root` de `style.css`
    _Requirements: 4.1, 5.4_
  - [x] 1.2. Verificar que `.status-pill.halted` usa `--changed-bg` / `--changed-text`; ajustar si difiere
    _Requirements: 4.1_
  - [x] 1.3. Añadir la clase `.status-pill.fuel-limit` con `background: var(--fuel-limit-bg)`, `color: var(--warn-text)`, `border-color: var(--active-border)`
    _Requirements: 2.3, 4.1_
  - [x] 1.4. Añadir la clase `.status-pill.syntax-error` con `background: var(--danger-bg)`, `color: var(--danger-text)`, `border-color: var(--danger-border)`
    _Requirements: 4.1, 4.2_
  - [x] 1.5. Verificar que el `gap` de `.sim-container` es `>= 1rem`; ajustar si es menor
    _Requirements: 5.1_

- [x] 2. Implementar `setBadge` y `setControlsEnabled` en `app.js`
  - [x] 2.1. Añadir `setBadge(state)` antes de `renderRegisters`, con mapa de etiquetas, títulos y lista `ALL_STATES` según el diseño
    _Requirements: 4.1, 4.4_
  - [x] 2.2. Añadir `setControlsEnabled(enabled)` que asigna `btnStep.disabled` y `btnAuto.disabled`
    _Requirements: 1.4_
  - [x] 2.3. Actualizar `showError(msg)`: añadir prefijo `"⚠ "` al mensaje, llamar `setControlsEnabled(!msg)` y `setBadge(msg ? 'syntax-error' : 'ready')`
    _Requirements: 1.1, 4.2, 4.3, 5.3_

- [x] 3. Reforzar `parseProgram` con validación de registro 0 en `app.js`
  - [x] 3.1. Tras capturar `n` en Z y S: si `n === 0`, retornar `{ error: \`Error de sintaxis en línea ${idx+1}: registro 0 no válido en "${lines[idx]}"\` }`
    _Requirements: 1.2_
  - [x] 3.2. Tras capturar `a`, `b` en T: si `a === 0 || b === 0`, retornar error con la misma estructura
    _Requirements: 1.2_
  - [x] 3.3. Tras capturar `a`, `b`, `q` en J: si `a === 0 || b === 0 || q === 0`, retornar error con la misma estructura
    _Requirements: 1.2_
  - [x] 3.4. Verificar que el mensaje de error para instrucción no reconocida mantiene el formato `"Error de sintaxis en línea N: «texto»"` con número de línea base 1
    _Requirements: 1.1_

- [x] 4. Reemplazar asignaciones directas a `runStatus` por `setBadge` en `app.js`
  - [x] 4.1. En `stepOnce`, reemplazar la asignación de "Detenido" / `.halted` por `setBadge("halted")`
    _Requirements: 2.2, 4.1_
  - [x] 4.2. En `stepOnce`, reemplazar la asignación de "Ejecutando" / `remove("halted")` por `setBadge("running")`
    _Requirements: 4.1_
  - [x] 4.3. En `resetMachine`, reemplazar la asignación de "Listo" por `setBadge("ready")` y añadir `setControlsEnabled(true)`
    _Requirements: 4.3_
  - [x] 4.4. Al final de `stepOnce`, tras incrementar `steps`: si `steps >= DEFAULT_FUEL && pc >= 1 && pc <= prog.length`, llamar `setBadge("fuel-limit")`, `stopAuto()` y retornar `false`
    _Requirements: 2.3, 2.4_

- [x] 5. Checkpoint de integración — validación y badges end-to-end
  - [x] 5.1. Abrir el simulador, escribir `Z(0)` y verificar: `#parse-error` muestra `"⚠ Error de sintaxis en línea 1: registro 0 no válido…"`, badge rojo, botones deshabilitados
    _Requirements: 1.1, 1.2, 1.4, 4.2_
  - [x] 5.2. Corregir a `Z(1)` y verificar: `#parse-error` oculto, badge `"Listo"`, botones habilitados
    _Requirements: 1.3, 4.3_
  - [x] 5.3. Cargar el ejemplo de suma, ejecutar con Auto y verificar: badge `"Detenido"` verde, `#step-display` correcto
    _Requirements: 2.1, 2.2_
  - [x] 5.4. Escribir `J(1,1,1)` con R1=R2=0, ejecutar con Auto y verificar: badge `"Límite alcanzado"` amarillo, `title` del badge = `"posible ciclo infinito"`
    _Requirements: 2.3, 2.4_

- [x] 6. Añadir las tres pruebas formales en `URM.lean`
  - [x] 6.1. Añadir `theorem z_clears_r1 : eval [.Z 1] [5] 1 = some 0 := rfl` tras `theorem add_3_4`
    _Requirements: 3.1, 3.4_
  - [x] 6.2. Añadir `theorem t_copies_r1_to_r2 : eval [.T 1 2] [3, 0] 1 = some 3 := rfl`
    _Requirements: 3.2, 3.4_
  - [x] 6.3. Añadir `theorem infinite_loop_no_fuel : eval [.J 1 1 1] [] 0 = none := rfl`
    _Requirements: 3.3, 3.4_
  - [x] 6.4. Verificar que `add_3_4`, los `#eval` existentes y los tres teoremas nuevos compilan sin errores en VS Code con la extensión Lean 4
    _Requirements: 3.4_

- [x] 7. Verificación visual final y responsivo
  - [x] 7.1. Comprobar en viewport < 960 px que el `split-grid` colapsa a una columna sin solapamiento de badges
    _Requirements: 5.2_
  - [x] 7.2. Comprobar en viewport < 680 px que el `instr-grid` de Bienvenida colapsa a una columna
    _Requirements: 5.2_
  - [x] 7.3. Verificar con WebAIM Contrast Checker que los cinco estados de badge superan ratio 4.5:1
    _Requirements: 4.4_

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4", "1.5"] },
    { "id": 1, "tasks": ["2.1", "2.2", "6.1", "6.2", "6.3"] },
    { "id": 2, "tasks": ["2.3", "6.4"] },
    { "id": 3, "tasks": ["3.1", "3.2", "3.3", "3.4"] },
    { "id": 4, "tasks": ["4.1", "4.2", "4.3", "4.4"] },
    { "id": 5, "tasks": ["5.1", "5.2", "5.3", "5.4"] },
    { "id": 6, "tasks": ["7.1", "7.2", "7.3"] }
  ]
}
```

## Notes

- Las tareas 1.x (CSS) y 6.x (Lean 4) son independientes entre sí y pueden hacerse en cualquier orden antes de sus dependientes.
- La tarea 2.3 depende de 2.1 y 2.2 porque `showError` llama a `setBadge` y `setControlsEnabled`.
- Las tareas 3.x y 4.x requieren que 2.x esté completo para poder llamar a `setBadge` y `setControlsEnabled`.
- El checkpoint 5.x es una verificación manual; no produce artefactos de código.
- Para probar los teoremas Lean 4 (6.4) se necesita VS Code con la extensión `leanprover.lean4` o `lake build` si existe un `lakefile.lean` en el proyecto.
