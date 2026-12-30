# Requirements Document

## Introduction

Este documento especifica las mejoras puntuales al Simulador URM en Lean 4 en tres áreas: validación de sintaxis con contexto de línea, veracidad formal del motor Lean 4 y jerarquía visual de la interfaz. El simulador ya está operativo; estas mejoras incrementan su corrección, claridad y usabilidad sin alterar su arquitectura ni su flujo principal.

## Glossary

- **URM** (Unbounded Register Machine): modelo de cómputo con registros naturales y cuatro instrucciones (Z, S, T, J).
- **Instrucción válida**: expresión que coincide con una de las formas `Z(n)`, `S(n)`, `T(m,n)` o `J(m,n,q)` donde `n`, `m`, `q` son enteros ≥ 1.
- **Registro R0**: registro de índice cero, que no existe en la URM clásica (los registros empiezan en R1).
- **Error de sintaxis**: cualquier línea no vacía del editor que no sea una instrucción válida.
- **Límite de pasos (fuel)**: cota máxima de pasos de ejecución configurada en `DEFAULT_FUEL`; al agotarse la máquina no se ha detenido formalmente.
- **Ciclo infinito**: programa cuya ejecución no termina para las entradas dadas (p. ej. `J(1,1,1)` con R1 = R1).
- **Badge de estado**: elemento visual compacto (píldora/etiqueta) que informa el estado actual del simulador.
- **Parser** (`parseProgram`): función JavaScript en `app.js` que convierte el texto del editor en una lista de instrucciones.
- **Motor Lean 4** (`URM.lean`): definición formal del modelo URM en Lean 4 que sirve de referencia semántica para el simulador.
- **Prueba `rfl`**: prueba de Lean 4 que verifica una igualdad por evaluación directa (cómputo puro, sin tácticas).

---

## Requirements

### Requirement 1: Validación de sintaxis con número de línea

**User Story:** Como estudiante que escribe un programa URM, quiero ver exactamente en qué línea está el error y qué lo causó, para corregirlo sin tener que contar líneas manualmente.

#### Acceptance Criteria

**1.1** WHEN el usuario escribe o pega texto en el editor y una línea no vacía no es una instrucción válida, THE simulador SHALL mostrar en el área `#parse-error` el mensaje `"Error de sintaxis en línea N: «texto de la línea»"` donde `N` es el número de línea (base 1) de la primera línea inválida encontrada.

**1.2** WHEN el parser detecta que alguna instrucción usa el registro número `0` (p. ej. `Z(0)`, `S(0)`, `T(0,1)`, `J(0,1,2)`), THE simulador SHALL tratar esa instrucción como un error de sintaxis e incluir en el mensaje el número de línea y la indicación `"registro 0 no válido"`.

**1.3** WHEN el texto del editor no contiene errores de sintaxis, THE simulador SHALL mantener el área `#parse-error` oculta (`hidden`).

**1.4** WHEN se muestra un error de sintaxis, THE simulador SHALL deshabilitar los botones `#btn-step` y `#btn-auto` para impedir la ejecución con un programa inválido.

---

### Requirement 2: Contador de pasos y aviso de límite alcanzado

**User Story:** Como usuario del simulador, quiero saber cuántos pasos se ejecutaron en total y recibir un aviso claro si el programa agotó el límite de pasos, para distinguir entre una terminación real y un posible ciclo infinito.

#### Acceptance Criteria

**2.1** THE simulador SHALL mostrar el número total de pasos ejecutados en el elemento `#step-display` en todo momento, actualizado tras cada paso individual o al finalizar la ejecución automática.

**2.2** WHEN la ejecución automática termina porque la máquina se detuvo formalmente (el PC sale del rango del programa), THE simulador SHALL mostrar el badge `#run-status` con el texto `"Detenido"` y la clase CSS `halted`.

**2.3** WHEN la ejecución automática termina porque se agotaron los `DEFAULT_FUEL` pasos sin que la máquina se hubiera detenido, THE simulador SHALL mostrar el badge `#run-status` con el texto `"Límite alcanzado"`, la clase CSS `fuel-limit`, y un color de fondo visualmente distinto del badge `halted`.

**2.4** IF el límite de pasos se agota, THEN THE simulador SHALL mostrar junto al badge un texto de ayuda `"posible ciclo infinito"` que sea accesible mediante el atributo `title` o `aria-label` del badge.

---

### Requirement 3: Pruebas formales en URM.lean

**User Story:** Como verificador formal, quiero que `URM.lean` incluya al menos tres pruebas `rfl` que cubran las instrucciones básicas Z y T y el comportamiento de `run` con `fuel 0`, para garantizar que la semántica Lean 4 es correcta en casos concretos.

#### Acceptance Criteria

**3.1** THE motor Lean 4 SHALL contener una prueba `theorem` con táctica `rfl` que verifique que `Z(1)` aplicada a `R1 = 5` produce `R1 = 0`; es decir, que `eval [.Z 1] [5] fuel = some 0` para algún `fuel ≥ 1`.

**3.2** THE motor Lean 4 SHALL contener una prueba `theorem` con táctica `rfl` que verifique que `T(1,2)` aplicada a `[R1=3, R2=0]` produce `R1=3` en la salida; es decir, que `eval [.T 1 2] [3, 0] fuel = some 3` para algún `fuel ≥ 1`.

**3.3** THE motor Lean 4 SHALL contener una prueba `theorem` con táctica `rfl` que verifique que ejecutar el programa `[.J 1 1 1]` (ciclo infinito incondicional) con `fuel = 0` devuelve `none`.

**3.4** WHEN se añaden las pruebas, THE motor Lean 4 SHALL mantener compilable la definición existente `theorem add_3_4` y los `#eval` de ejemplo sin modificarlos.

---

### Requirement 4: Badges de estado diferenciados

**User Story:** Como usuario, quiero ver de un vistazo si el simulador está listo, ejecutando, detenido correctamente, en límite de pasos o en error de sintaxis, mediante badges visuales claramente distinguibles por color y texto.

#### Acceptance Criteria

**4.1** THE simulador SHALL definir cuatro variantes de badge: `ready` (texto `"Listo"`, color neutro), `running` (texto `"Ejecutando"`), `halted` (texto `"Detenido"`, color verde/éxito), `fuel-limit` (texto `"Límite alcanzado"`, color amarillo/advertencia) y `syntax-error` (texto `"Error de sintaxis"`, color rojo/peligro).

**4.2** WHEN el editor contiene un error de sintaxis, THE simulador SHALL aplicar la clase `syntax-error` al badge `#run-status` y cambiar su texto a `"Error de sintaxis"`.

**4.3** WHEN el error de sintaxis se corrige y el programa vuelve a ser válido, THE simulador SHALL revertir el badge a la variante `ready`.

**4.4** THE simulador SHALL garantizar que los colores de los cinco estados tengan una relación de contraste ≥ 4.5:1 con el texto del badge, conforme a WCAG 2.1 AA.

---

### Requirement 5: Jerarquía visual y espaciado

**User Story:** Como usuario de pantallas pequeñas o con baja visión, quiero que la interfaz tenga tamaños de texto, espaciados y contrastes coherentes, para leer la información sin esfuerzo adicional.

#### Acceptance Criteria

**5.1** THE simulador SHALL aplicar un espaciado vertical mínimo de `1rem` entre las secciones principales (`registers-section`, paneles `split-grid`, barras de estado) para evitar que los elementos se superpongan o presenten compresión visual.

**5.2** THE simulador SHALL mantener el diseño responsivo existente: en viewports < 960 px el `split-grid` SHALL colapsar a una sola columna, y en viewports < 680 px el `instr-grid` SHALL colapsar a una sola columna.

**5.3** WHEN se muestra el mensaje de error de sintaxis en `#parse-error`, THE simulador SHALL presentar un icono o prefijo textual `"⚠"` antes del mensaje para distinguirlo de la barra de conexión Lean 4 cercana.

**5.4** THE simulador SHALL conservar las variables CSS en `:root` como fuente única de todos los colores y tipografías; no SHALL introducir valores hexadecimales o RGB nuevos fuera de `:root`.
