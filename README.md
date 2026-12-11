# SIMULADOR_URM

Simulador de **Máquina de Registros Ilimitados (URM — Unlimited Register Machine)** basado en el modelo de Nigel Cutland (*Computability*) y [URMsim](https://sites.oxy.edu/rnaimi/home/URMsim.htm), con **ejecución directa en el kernel real de Lean 4**.

- **Sitio en vivo (GitHub Pages):** https://angi3arias.github.io/SIMULADOR_URM/

## Cómo funciona
- Escribes un programa URM con las instrucciones clásicas (`Z(n)`, `S(n)`, `T(m, n)`, `J(m, n, q)`) y los valores iniciales de los registros (`R1 … R8`).
- Al pulsar **▶ Ejecutar en Lean 4**, la página genera el archivo completo con la formalización de `URM.lean` + tu programa + `#eval URM.eval` + `#eval URM.trace` y lo ejecuta directamente en el kernel real de **Lean 4 Web** embebido en la página.
- Además, cada commit en `main` ejecuta `lean URM.lean` en **GitHub Actions** para verificar que la formalización compila y pasa las pruebas en Lean 4.

## Instrucciones soportadas
- `Z(n)`: asigna `0` al registro `R_n`.
- `S(n)`: incrementa en `1` el registro `R_n`.
- `T(m, n)`: copia el contenido de `R_m` en `R_n`.
- `J(m, n, q)`: si `R_m = R_n`, salta a la instrucción `q`; en caso contrario avanza a la siguiente.
