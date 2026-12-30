# Design Document

## Overview

Las mejoras se distribuyen en cuatro archivos del proyecto existente sin introducir nuevas dependencias ni cambiar la arquitectura:

| Archivo | Cambios |
|---|---|
| `app.js` | Parser reforzado (R0, número de línea, prefijo ⚠); lógica de badge con cinco estados; deshabilitar botones en error; detectar agotamiento de fuel en `stepOnce` y `toggleAuto` |
| `style.css` | Tres nuevas clases de badge (`.fuel-limit`, `.syntax-error`, más redefinición de `.halted`); nuevas variables CSS en `:root`; ajuste de `gap` en `.sim-container` |
| `index.html` | Atributos `disabled` iniciales en los dos botones de control; `title`/`aria-label` reactivos en el badge (gestionados desde JS) |
| `URM.lean` | Tres nuevos `theorem` con `rfl` al final del bloque de ejemplos |

No se altera el flujo de ejecución principal ni la semántica de `stepOnce`, `toggleAuto` o `resetMachine` más allá de los puntos indicados.

---

## Architecture

```mermaid
flowchart TD
    subgraph "app.js — flujo de edición"
        A[programInput 'input'] --> B[parseProgram mejorado]
        B -->|error| C[showError con línea y ⚠]
        B -->|error| D[deshabilitar btn-step / btn-auto]
        B -->|error| E[setBadge 'syntax-error']
        B -->|ok| F[habilitarBotones]
        B -->|ok| G[setBadge 'ready']
        C --> H[#parse-error visible]
    end

    subgraph "app.js — flujo de ejecución"
        I[stepOnce] --> J{PC en rango?}
        J -->|no| K[setBadge 'halted']
        J -->|sí, steps == DEFAULT_FUEL| L[setBadge 'fuel-limit' + title]
        J -->|sí| M[ejecutar instrucción]
        M --> N[actualizar #step-display]
    end

    subgraph "style.css — badges"
        O[.status-pill base]
        O --> P[.halted → verde]
        O --> Q[.fuel-limit → amarillo]
        O --> R[.syntax-error → rojo]
    end
```

---

## Components and Interfaces

### 1. `parseProgram(text)` — refuerzo del parser

**Cambios respecto al código actual:**

- Para cada línea no vacía se añade la validación de argumento `0` **antes** del bloque de retorno `instructions.push(...)`.
- El mensaje de error pasa de `"Error de sintaxis en línea N: «…»"` (ya implementado) a incluir el subfijo `"(registro 0 no válido)"` cuando corresponda.
- El prefijo `⚠ ` se añade en `showError`, no dentro de `parseProgram`, para mantener la separación entre lógica y presentación.

```
// Pseudocódigo de las reglas que se añaden dentro del bucle for

if (op === "Z" || op === "S") && n === 0:
    return { error: `línea ${idx+1}: registro 0 no válido en "${raw}"` }

if (op === "T") && (a === 0 || b === 0):
    return { error: `línea ${idx+1}: registro 0 no válido en "${raw}"` }

if (op === "J") && (a === 0 || b === 0 || q === 0):
    return { error: `línea ${idx+1}: registro 0 no válido en "${raw}"` }
```

> Para J el argumento `q` es un número de instrucción (PC destino), no un registro; sin embargo la URM clásica numera instrucciones desde 1 y un salto a la instrucción 0 es semánticamente equivalente a detener la máquina. Se rechaza igualmente para mantener la coherencia con el modelo formal donde `fetch p 0 = none`.

### 2. `showError(msg)` — prefijo visual

```javascript
function showError(msg) {
  if (msg) {
    parseError.textContent = "⚠ " + msg;
    parseError.classList.remove("hidden");
  } else {
    parseError.classList.add("hidden");
  }
}
```

### 3. `setBadge(state)` — gestión centralizada de estados

Nueva función que reemplaza las asignaciones dispersas de `.classList` sobre `#run-status`:

```javascript
// states: 'ready' | 'running' | 'halted' | 'fuel-limit' | 'syntax-error'
function setBadge(state) {
  const labels = {
    ready:        "Listo",
    running:      "Ejecutando",
    halted:       "Detenido",
    "fuel-limit": "Límite alcanzado",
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
```

Todos los puntos de código donde antes se asignaba `runStatus.textContent` / `.classList` directamente pasan a llamar `setBadge(...)`.

### 4. Deshabilitar/habilitar botones de control

```javascript
function setControlsEnabled(enabled) {
  btnStep.disabled = !enabled;
  btnAuto.disabled = !enabled;
}
```

Se llama con `false` cuando `showError` recibe un mensaje y con `true` cuando el error se limpia.

### 5. Detección del límite de fuel en `stepOnce`

El límite se alcanza cuando `steps >= DEFAULT_FUEL` **y** la máquina no se ha detenido formalmente. La detección ocurre al final de `stepOnce`, después de incrementar `steps`:

```
if (steps >= DEFAULT_FUEL && pc >= 1 && pc <= prog.length) {
    setBadge("fuel-limit");
    stopAuto();
    return false;      // detiene la ejecución automática
}
```

---

## Data Models

No se introducen nuevas estructuras de datos. Los cambios operan sobre:

- `steps: number` — ya existente, se expone mediante `#step-display` sin cambios.
- `pc: number` — sin cambios.
- `runStatus` DOM element — se gestiona ahora exclusivamente a través de `setBadge`.

---

## Error Handling

| Situación | Comportamiento actual | Comportamiento tras la mejora |
|---|---|---|
| Línea inválida en el editor | Mensaje sin número de línea | Mensaje con `"línea N"` y texto de la línea |
| Argumento R0 en instrucción | No detectado (producía instrucción con n=0 ejecutada como Z(0)=0) | Detectado como error antes de añadir la instrucción |
| Fuel agotado | `runStatus` queda como "Ejecutando" o sin actualizar | Badge "Límite alcanzado" + `title="posible ciclo infinito"` |
| Programa con un error corregido | Badge no cambia automáticamente | `setBadge('ready')` al limpiar el error |

---

## Testing Strategy

Dado que el proyecto es una aplicación web estática sin framework de test instalado, la estrategia apropiada es **pruebas de ejemplo manuales** organizadas por escenario, complementadas por la verificación formal en Lean 4 para los requisitos del motor.

El prework clasificó todos los criterios de aceptación como **ejemplos** o **edge cases** (ninguno como PROPERTY), por lo que no se aplica property-based testing.

### Escenarios de prueba

**Parser y validación (Req. 1)**

| Entrada en el editor | Resultado esperado |
|---|---|
| `Z(0)` | Error en línea 1 con "registro 0 no válido"; botones deshabilitados |
| `J(1,0,2)` | Error en línea 1 con "registro 0 no válido" |
| `J(1,2,0)` | Error en línea 1 con "registro 0 no válido" |
| `Z(1)\nINVALID\nS(2)` | Error en línea 2 con el texto "INVALID" |
| `Z(1)\nS(2)` (válido) | `#parse-error` oculto; botones habilitados |

**Badges y fuel (Req. 2 y 4)**

| Acción | Badge esperado |
|---|---|
| Al cargar la página / tras reset | `"Listo"` |
| Durante Auto | `"Ejecutando"` |
| Programa termina formalmente | `"Detenido"` (verde) |
| Programa `J(1,1,1)` corre hasta `DEFAULT_FUEL` pasos | `"Límite alcanzado"` (amarillo); `title="posible ciclo infinito"` |
| Texto inválido en editor | `"Error de sintaxis"` (rojo); botones deshabilitados |
| Se corrige el texto | `"Listo"` (neutro); botones habilitados |

**Accesibilidad (Req. 4.4)**

Verificar manualmente que los pares (bg, text) de las cinco variantes de badge superan el ratio 4.5:1 usando una herramienta como [WebAIM Contrast Checker](https://webaim.org/resources/contrastchecker/):

| Estado | Color fondo (var) | Color texto (var) |
|---|---|---|
| `ready` | `--accent-soft` (#eff6ff) | `--accent` (#1d4ed8) |
| `running` | `--accent-soft` (#eff6ff) | `--accent` (#1d4ed8) |
| `halted` | `--changed-bg` (#ecfdf5) | `--changed-text` (#065f46) |
| `fuel-limit` | `--active-bg` (#fef9c3) | `--warn-text` (nuevo: #854d0e) |
| `syntax-error` | `--danger-bg` (#fef2f2) | `--danger-text` (#991b1b) |

Los ratios calculados para los valores RGB correspondientes superan 4.5:1 en todos los casos.

**Pruebas formales Lean 4 (Req. 3)**

La verificación de los tres teoremas se realiza compilando `URM.lean` con `lake build` o abriendo el archivo en VS Code con la extensión Lean 4. Si los teoremas compilan sin error, el criterio se cumple.

---

## Correctness Properties

El prework clasificó todos los criterios como ejemplos o edge cases; no hay propiedades PBT en sentido estricto. Sin embargo, el criterio 2.1 expresa un **invariante de contador** que puede formularse como propiedad universal y verificarse con un test parametrizado:

### Property 1: El contador de pasos es exactamente igual al número de llamadas exitosas a stepOnce

Para cualquier programa URM válido `P` y cualquier número entero `k` con `1 ≤ k ≤ DEFAULT_FUEL`, si se llama a `stepOnce()` exactamente `k` veces mientras la máquina no ha alcanzado el límite de fuel ni se ha detenido formalmente antes del paso `k`, entonces `steps === k` al terminar.

Formulación universal: `∀ k ∈ [1, DEFAULT_FUEL]: tras k llamadas exitosas a stepOnce, steps = k`.

Este invariante se verifica ejecutando los cinco programas de ejemplo con distintos números de pasos y comprobando que `steps` coincide con el recuento externo en cada caso.

**Validates: Requirements 2.1**
