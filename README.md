# SIMULADOR_URM

Simulador de **Máquina de Registros Ilimitados (URM — Unlimited Register Machine)** basado en el modelo de Nigel Cutland (*Computability*) y [URMsim](https://sites.oxy.edu/rnaimi/home/URMsim.htm).

## Contenido
- **Interfaz web (`index.html`, `style.css`, `app.js`)**: simulador interactivo con ejecución paso a paso, traza, editor de registros, ejemplos predefinidos y exportación directa a código Lean 4.
- **Formalización en Lean 4 (`URM.lean`)**: definición de instrucciones (`Z`, `S`, `T`, `J`), semántica operacional (`step`, `run`, `trace`, `eval`) y pruebas por cómputo sin dependencias externas.

## Instrucciones soportadas
- `Z(n)`: asigna `0` al registro `R_n`.
- `S(n)`: incrementa en `1` el registro `R_n`.
- `T(m, n)`: copia el contenido de `R_m` en `R_n`.
- `J(m, n, q)`: si `R_m = R_n`, salta a la instrucción `q`; en caso contrario avanza a la siguiente.
