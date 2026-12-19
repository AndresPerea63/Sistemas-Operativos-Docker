# Informe IEEE: secciones de Persona C (borrador con tablas por llenar)

> Los valores `—` se llenan con las mediciones reales de `evidencias/`. No inventar datos.

## Abstract (150–250 palabras)

En este proyecto armamos un servidor con varios servicios en Docker (nginx, PostgreSQL, pgAdmin, Jupyter y un monitor) sobre Ubuntu en WSL2, y le pusimos dos tipos de carga para ver qué le pasaba al sistema. La primera fue una aplicación web propia hecha en Next.js que bombardea al servidor y a la base de datos de cuatro formas: muchas peticiones HTTP, consultas pesadas, inserciones masivas y bloqueos entre transacciones. La segunda fue el entrenamiento de una red neuronal con PyTorch dentro de Jupyter. Medimos todo con htop, vmstat, iostat, docker stats y las vistas de PostgreSQL, primero con el sistema en reposo, luego cada carga por separado, después las dos juntas y al final tras detener todo. Con el sistema quieto la CPU estaba casi libre y la app respondía en unos 4 milisegundos. Con todo encendido la CPU llegó cerca del 93 %, la carga del sistema pasó de 30 y la respuesta de la app subió a 137 milisegundos. El culpable principal fue PostgreSQL, que llegó a usar más de diez núcleos. Limitar Jupyter a un núcleo no sirvió, pero limitar PostgreSQL a cuatro bajó la respuesta a 24 milisegundos. Dos minutos después de apagar todo, el sistema volvió a la normalidad.

## IV. Resultados

### Tabla I. Recursos por escenario (promedio de 2 s entre muestras; pico entre paréntesis)

CPU total = us+sy de `vmstat` (12 hilos lógicos). RAM libre = columna `free` de `vmstat` (mínimo). La latencia es la de `GET /api/ping` de la app Next.js medida con `curl` cada 2 s.

| Escenario | CPU total | Cola `r` (pico) | load avg 1 min (pico) | RAM libre mín. | swap si/so | %wa | `pg` activas (pico) | locks esperando (pico) | Latencia media / p95 / máx (ms) |
|---|---|---|---|---|---|---|---|---|---|
| Reposo | 4 % | 0,2 (3) | 0,9 | 4.625 MB | 0 / 0 | 0,0 | 1 | 0 | 4 / 5 / 21 |
| Web (4 mecanismos, 50 s c/u) | 33 % | 6,6 (34) | 16,3 | 5.401 MB | 0 / 0 | 0,4 (3) | 28 | 19 | 22 / 82 / 98 |
| Solo notebook | 11 % | 0,8 (5) | 2,7 | 1.057 MB | 0 / 0 | 0,0 | 1 | 0 | 11 / 17 / 118 |
| Simultáneo (HTTP+Query+notebook) | 93 % | 31,0 (50) | 34,0 | 495 MB | 0 / 0 | 0,0 | 29 | 0 | 137 / 240 / 299 |
| Simultáneo + `--cpus 1.0` a Jupyter | 94 % | 30,2 (47) | 34,6 | 590 MB | 0 / 0 | 0,0 | 29 | 0 | 137 / 247 / 350 |
| **Simultáneo + `--cpus 4` a postgres (+ jupyter a 1 CPU)** | **48 %** | **5,8 (41)** | **27,9** | 489 MB | 0 / 0 | 0,1 (4) | 30 | 0 | **24 / 60 / 225** |
| Recuperación (2 min después) | 4 % | 0,5 (2) | 3,3 (decayendo) | 8.834 MB | 0 / 0 | 0,0 | 1 | 0 | 7 / 10 / 12 |

Notas: el load average pico de la recuperación es el residuo de la carga anterior (promedio de 1 min). No hubo swap ni OOM en ningún escenario, pero en el simultáneo la RAM libre bajó a ~0,5 GB. Con `IMG_RESIZE=2500` el proceso de entrenamiento llega a ~8,4 GB (5 GB solo en el primer batch).

### Tabla II. CPU% por contenedor (`docker stats`, promedio / pico; 100 % = 1 hilo)

| Escenario | postgres | stress-app (node) | api | jupyter (python3) |
|---|---|---|---|---|
| Reposo | 1 / 9 | <1 | <1 | 9 / 30 |
| Web | 300 / 1.192 | 24 / 153 | 14 / 120 | 10 / 46 |
| Solo notebook | 3 / 18 | 1 / 20 | <1 | 91 / 171 |
| Simultáneo | 874 / 1.091 | 79 / 174 | 45 / 115 | 91 / 151 |
| Simultáneo + `--cpus 1.0` | 871 / 1.062 | 80 / 193 | 46 / 92 | 91 / 153 |
| Simultáneo + `--cpus 4` a postgres (+ jupyter a 1 CPU) | **369 / 434** | 49 / 205 | 33 / 97 | 91 / 121 |
| Recuperación | 3 / 16 | 1 / 7 | <1 | 8 / 28 |

RAM del contenedor `jupyter` (máx.): reposo 109 MiB, solo notebook 8.309 MiB, simultáneo 8.519 MiB.

### Tabla III. I/O de disco durante el Insert Flood (`iostat -xz`, dispositivo `sdd`, donde vive el volumen de Docker)

| Escenario | w/s promedio (pico) | `w_await` máx. | %util máx. |
|---|---|---|---|
| Web (incluye Insert Flood) | 230 (1.678) | 122,9 ms | 57 % |
| Solo notebook | 4 (54) | 17,6 ms | 4 % |
| Simultáneo | 3 (48) | 19,0 ms | 3 % |

### Tabla IV. Entrenamiento (segundos por batch, intervalo entre los prints de los batches 0 y 2)

| Escenario | s/batch | Observación |
|---|---|---|
| Solo notebook | 74 | Solo 3 batches en la ventana de 270 s: muestra mínima |
| Simultáneo | 63,5 | No hubo desaceleración medible del entrenamiento |
| Simultáneo + `--cpus 1.0` | 60,5 | Igual: el límite no cambió nada |
| Simultáneo + `--cpus 4` a postgres (+ jupyter a 1 CPU) | 59,5 | Sin cambio: el entrenamiento no era el afectado |

**Resultado de las optimizaciones (escenario simultáneo, misma carga: HTTP Flood 50 conexiones + Query Flood 20 + notebook):**

| Medida | Latencia media (ms) | p95 (ms) | CPU total | Cola `r` promedio | `postgres` CPU promedio |
|---|---|---|---|---|---|
| Sin optimizar | 137 | 240 | 93 % | 31,0 | 874 % |
| `docker update --cpus 1.0 jupyter` | 137 | 247 | 94 % | 30,2 | 871 % |
| `docker update --cpus 4 postgres` (jupyter seguía limitado a 1 CPU) | **24** | **60** | **48 %** | **5,8** | **369 %** |

1. Limitar Jupyter a 1 CPU no cambió nada: ya usaba ~91 % de un hilo, y el consumidor dominante era `postgres` (hasta 1.091 % de CPU por el Query Flood).
2. Limitar `postgres` a 4 de los 12 hilos redujo la latencia media de 137 a 24 ms (−82 %), el p95 de 240 a 60 ms y la cola de ejecución de 31 a 5,8. Los hilos liberados quedaron para `node` y `python3`.
3. El entrenamiento no cambió de ritmo en ninguno de los casos (60–74 s/batch), con la salvedad de que cada cifra sale de un solo intervalo.
4. Costo: con menos CPU, el Query Flood completa menos consultas por segundo (no se midió el caudal). Es la compensación de proteger a la app y al entrenamiento.

Nota de validez: en la medición de `postgres` a 4 CPUs el límite de 1 CPU de Jupyter de la prueba anterior no se había quitado (el comando `docker update --cpus 0` no lo elimina; ya se corrigió en `scripts/optimize.sh`). Como limitar solo Jupyter no cambió la latencia (137 ms en ambos casos), la mejora observada (137 a 24 ms) se atribuye al límite de `postgres`; falta repetir la medición con solo ese límite.

Capturas a incluir (figuras): `reposo_htop`, `web_htop`, `web_pgstat`, `notebook_htop`, `simultaneo_htop`, `simultaneo_vmstat`, `simultaneo_iostat`, `simultaneo_dockerstats`, `recuperacion_htop`.

## V. Análisis

**¿Qué proceso causó el estrés?** Depende del escenario. Cuando solo corrió la app web, el que más trabajó fue PostgreSQL: llegó hasta 1.192 % de CPU, que es como usar casi doce núcleos a la vez, y el servidor de la app (node) llegó a 153 %. Cuando solo corrió el notebook, el que se llevó todo fue python3 dentro de Jupyter: casi un núcleo completo de CPU y unos 8,3 GB de memoria. Y cuando corrió todo junto, PostgreSQL volvió a ser el que más pesó (874 % de promedio), con node y python3 detrás.

**¿Qué recurso fue el cuello de botella?** Fue la CPU en casi todos los casos. En el escenario conjunto el procesador estaba ocupado el 93 % del tiempo, la cola de procesos esperando turno era de unos 31 (y llegó a 50) con solo 12 hilos disponibles, y el load average pasó de 34. La memoria sí se puso justa, porque quedaron apenas 495 MB libres, pero no llegó a usarse swap ni saltó el OOM Killer. El disco solo se notó con las inserciones masivas, donde llegó a unas 1.678 escrituras por segundo y a tardar hasta 123 ms en atender cada una, pero aun así quedó lejos de saturarse (57 % de uso).

**¿Cómo se detectó?** Con htop se veía de entrada quién estaba arriba de todo. Con `docker stats` se confirmaba de qué contenedor era cada proceso. Con `vmstat` se veía la CPU casi toda ocupada y la cola de procesos creciendo, y con `iostat` el trabajo del disco. En PostgreSQL, `pg_stat_activity` mostró unas 29 conexiones activas a la vez, y con el mecanismo de bloqueos aparecieron hasta 19 sesiones esperando un lock. Además, la latencia de la app nos dio el efecto real: pasó de 4 ms en reposo a 137 ms cuando todo estaba encendido, o sea unas 30 veces más lenta.

**¿Qué se hizo para solucionarlo?** Probamos dos cosas. Primero limitamos Jupyter a un núcleo (`docker update --cpus 1.0`), pensando que el entrenamiento era el problema. No cambió nada: la latencia siguió en 137 ms. Tiene sentido, porque Jupyter ya usaba casi un núcleo y el que realmente se estaba comiendo la máquina era PostgreSQL. Entonces limitamos PostgreSQL a 4 núcleos de los 12. Ahí sí cambió mucho: la latencia bajó a 24 ms, el uso total de CPU a 48 % y la cola de procesos de 31 a unos 6. Los núcleos que soltó PostgreSQL los aprovecharon la app y el entrenamiento. Lo que se paga es que las consultas pesadas van más lentas, aunque eso no lo medimos.

**Una cosa que nos sorprendió:** el entrenamiento casi no se vio afectado por la carga. Tardó entre 60 y 74 segundos por batch en los tres escenarios, incluso cuando todo estaba encendido. Pero hay que tomar eso con cuidado, porque solo alcanzamos a medir un intervalo por escenario en los 5 minutos.

**La cadena completa**, para el escenario principal: encendimos HTTP Flood y Query Flood junto con el notebook, lo que puso a PostgreSQL, node y python3 a pedir CPU al mismo tiempo; la CPU se saturó, y eso se vio en htop y vmstat como una cola larga y un load alto; la consecuencia fue que la app tardó mucho más en responder. La decisión que sí funcionó fue ponerle un tope de CPU a PostgreSQL.

## VI. Conclusiones

Lo más claro que nos dejó el proyecto es que cuando algo va lento hay que mirar primero quién se está comiendo los recursos, antes de arreglar nada. Nuestra primera idea fue limitar Jupyter porque el entrenamiento de la red neuronal parecía lo más pesado, y no sirvió. Fue al fijarnos en `docker stats` que vimos que el problema real era PostgreSQL. Con eso pusimos el límite en el lugar correcto y la mejora fue grande. También vimos que tener muchos servicios compartiendo la misma máquina funciona bien mientras no haya carga, pero cuando la hay, todos se pisan entre sí.

Aprendimos además varias cosas prácticas. El notebook del profe necesitó ajustes para que corriera en nuestro equipo: tuvimos que forzar el modo `fork` de los procesos que cargan los datos, porque la versión nueva de Python usa otro modo con el que fallaba, y bajar el tamaño de las capas del modelo, que con la configuración original pedía más memoria de la que tiene la máquina (unos 17 GB frente a los 12 de WSL). Y que un script en Windows con saltos de línea distintos puede fallar sin avisar, algo que nos pasó un par de veces.

Hay varias limitaciones. Todo se hizo en un solo computador con WSL2, así que los resultados dependen de esa máquina. El monitor mide la máquina virtual de WSL2 y no todo Windows. Las mediciones del entrenamiento (segundos por batch) salen de muy pocos puntos, así que no se puede concluir mucho de ellas. Tampoco medimos cuántas consultas por segundo se pierden al limitar PostgreSQL, ni repetimos cada escenario varias veces para ver cuánto varían los números.

Como trabajo futuro, se podrían dejar los límites de CPU y memoria fijos en el `docker-compose.yml` para que no haya que aplicarlos a mano, repetir cada prueba varias veces y con más tiempo, medir cuántas consultas se pierden al limitar la base de datos, y probar con otras estrategias como cambiar la prioridad de los procesos o usar menos conexiones en las pruebas de carga.
