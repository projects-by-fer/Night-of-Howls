# Night of Howls

Juego digital de deducción social inspirado en *Werewolf* (Hombre Lobo), desarrollado con HTML5, CSS3 y JavaScript para jugarse en navegador y proyectado para empaquetarse como aplicación Android sin anuncios ni compras integradas.

Link: https://projects-by-fer.github.io/Night-of-Howls/

## Función de la aplicación

**Night of Howls** organiza partidas de deducción social entre jugadores y bots con avatares de animales, alternando fases de noche y día hasta que se cumple la condición de victoria de uno de los bandos:

* **Roles principales**
  * Aldeano
  * Cazador
  * Vidente
  * Médico
  * Hechicera
  * Lobo
  
* **Flujo de partida**
  * Asignación de roles y presentación visual con identidad de lobo gris.
  * Acciones nocturnas según el rol activo (investigación, protección, hechizo o ataque).
  * Debate, votación diurna y eliminación de sospechosos.
  
* **Enfoque de producto**
  * Experiencia gratuita, sin anuncios ni microtransacciones.
  * Interfaz web pensada para ejecutarse en navegador y servir como base para un paquete Android (`.aab`).

## Arquitectura y tecnologías

Cada tecnología del proyecto cumple una función específica dentro del juego:

* **HTML5:** Define la estructura de las pantallas y la interfaz (inicio, selección/visualización de roles, tablero de jugadores, modales de acciones nocturnas, debate, votaciones y pantalla de resultados).
* **CSS3:** Se encarga de toda la parte visual y adaptable (diseño responsivo para distintos tamaños de pantalla, paleta oscura con identidad de lobo gris, avatares de animales, animaciones y transiciones entre el día y la noche).
* **JavaScript:** Controla la lógica completa del juego: asignación aleatoria de roles, turnos y fases de noche/día, acciones especiales de cada personaje, comportamiento de los bots, conteo de votos, eliminaciones y condiciones de victoria.

### Experiencia en página web y en móvil

* **Versión web (adaptable):** Pensada para jugarse directamente desde el navegador en computadora o celular, sin necesidad de instalar nada. El diseño se adapta al ancho de la pantalla para mantener legibles las tarjetas de jugadores, roles y botones de acción.

## Estado actual y notas

* El repositorio es público y cuenta con ejecuciones de `pages build and deployment` en `main`, aunque antes de empaquetar para Android conviene confirmar que la URL pública responda sin `404` y que `index.html` esté en la raíz con rutas relativas[cite: 2, 3, 4, 5].

## Creador y créditos
* Las imágenes utilizadas en el juego fueron creadas con la ayuda de **Gemini**.
* Creado por **Ana Fernanda Flores Ibarra** (`projects-by-fer`).
