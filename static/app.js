/* ==========================================================================
   MOTOR DEL JUEGO ESTILO REIGNS (Vanilla JS ES6+, cero dependencias)
   Todo el contenido textual, barras, personajes, intro y finales viene de:
   ./data/cartas.json
   ========================================================================== */

(() => {
    'use strict';

    /* ------------------------------------------------------------------------
       1. CONSTANTES DE CONFIGURACIÓN
       ------------------------------------------------------------------------ */
    const RUTA_JSON = '/static/cartas.json';
    const CLAVE_GUARDADO = 'reigns_carlos_save_v1';

    // Tiempos de la introducción cinematográfica (fáciles de ajustar)
    const DURACION_INTRO_FRASE_MS = 2500;          // Duración base por frase (~2 s)
    const DURACION_INTRO_EXTRA_CARACTER_MS = 22;   // Extra breve por carácter a partir de 40
    const DURACION_INTRO_MAX_EXTRA_MS = 1800;      // Límite máximo de tiempo extra
    const DURACION_INTRO_TITULO_MS = 2200;         // Pausa en la revelación final del título
    const DURACION_INTRO_FADE_OUT_MS = 320;        // Fundido de salida entre frases
    const DURACION_INTRO_SALIDA_START_MS = 360;    // Fundido final al entrar en "start"
    const DURACION_INTRO_REDUCED_MS = 240;         // Fundido simple con movimiento reducido

    const UMBRAL_PREVIEW_PX = 20;      // Píxeles arrastrados para mostrar vista previa
    const ROTACION_MAX_GRADOS = 12;    // Inclinación máxima de la carta al arrastrar
    const DURACION_SALIDA_MS = 300;    // Tiempo de la animación de salida lateral
    const DURACION_FEEDBACK_MS = 3800; // Tiempo del mensaje breve entre cartas
    const CLICKS_EASTER_EGG = 5;       // Pulsaciones seguidas en el título de "start"
    const VENTANA_EASTER_MS = 2000;    // Tiempo máximo entre pulsaciones del easter egg
    const SECUENCIA_KONAMI = [
        'ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown',
        'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight',
        'b', 'a'
    ];

    const prefiereMenosMovimiento = window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
        : false;

    /* ------------------------------------------------------------------------
       2. ESTADO GLOBAL DE LA APLICACIÓN
       ------------------------------------------------------------------------ */
    const estado = {
        datos: null,                 // Objeto cargado desde data/cartas.json
        mapaCartas: new Map(),       // Mapa id -> objeto carta (búsqueda rápida)
        clavesFinalesOrdenadas: [],  // Orden de las 6 claves de finales
        pantalla: 'start',           // 'intro' | 'start' | 'game' | 'gameover' | 'endings' | 'error'
        pantallaAnteriorFinales: 'start',

        // Estado de la secuencia cinematográfica (con token anti timers huérfanos)
        intro: {
            activa: false,
            token: 0,                  // Se incrementa en cada paso/salto para invalidar timeouts viejos
            timer: null,               // ID del único setTimeout activo de la intro
            frases: [],                // Frases válidas leídas desde meta.intro
            indice: 0,                 // 0..frases.length-1 = frases; === frases.length = título final
            saliendo: false            // true durante el fundido final hacia "start"
        },

        // Estado de la partida actual
        barrasReales: {},            // Valores SIN recortar (para desempates exactos)
        turno: 1,
        mazo: [],                    // Cartas barajadas con Fisher-Yates
        colaPendientes: [],          // [{ id, turnosRestantes }] para cartas encadenadas
        cartaActual: null,
        ultimaCartaId: null,
        bloqueado: false,            // Bloqueo anti doble clic durante animaciones/feedback

        // Progreso guardado en localStorage
        progreso: {
            recordTurnos: 0,
            finalesDesbloqueados: [],
            partidasJugadas: 0,
            introVista: false          // Se conserva incluso al reiniciar récords/finales
        },

        // Control de arrastre (Pointer Events)
        arrastre: {
            activo: false,
            pointerId: null,
            startX: 0,
            startY: 0,
            dx: 0
        },

        // Control de easter egg
        easterClicks: 0,
        ultimoClickTitulo: 0,
        indiceKonami: 0,

        // Temporizador de toast no bloqueante
        timerToast: null,

        // Referencias a los elementos DOM de cada barra: id -> { item, dot, track, fill }
        domBarras: new Map()
    };

    /* ------------------------------------------------------------------------
       3. REFERENCIAS AL DOM (cacheadas una sola vez al arrancar)
       ------------------------------------------------------------------------ */
    const dom = {
        vistas: {
            intro: document.getElementById('view-intro'),
            start: document.getElementById('view-start'),
            game: document.getElementById('view-game'),
            gameover: document.getElementById('view-gameover'),
            endings: document.getElementById('view-endings'),
            error: document.getElementById('view-error')
        },

        // Intro cinematográfica
        btnIntroSkip: document.getElementById('btn-intro-skip'),
        introStage: document.getElementById('intro-stage'),
        introPhrase: document.getElementById('intro-phrase'),
        introTitleWrap: document.getElementById('intro-title-wrap'),
        introTitle: document.getElementById('intro-title'),
        introDots: document.getElementById('intro-dots'),

        // Inicio
        startVersion: document.getElementById('start-version'),
        startTitle: document.getElementById('start-title'),
        startSubtitle: document.getElementById('start-subtitle'),
        startMedia: document.getElementById('start-media'),
        challengeBanner: document.getElementById('challenge-banner'),
        startRecordChip: document.getElementById('start-record-chip'),
        startRecordValue: document.getElementById('start-record-value'),
        startEndingsValue: document.getElementById('start-endings-value'),
        btnPlay: document.getElementById('btn-play'),
        btnOpenEndings: document.getElementById('btn-open-endings'),
        btnWatchIntro: document.getElementById('btn-watch-intro'),

        // Juego
        btnGameHome: document.getElementById('btn-game-home'),
        turnCounter: document.getElementById('turn-counter'),
        barsContainer: document.getElementById('bars-container'),
        characterName: document.getElementById('card-character-name'),
        characterSubtitle: document.getElementById('card-character-subtitle'),
        cardQuestion: document.getElementById('card-question'),
        cardUnderlay: document.getElementById('card-underlay'),
        cardActive: document.getElementById('card-active'),
        cardMedia: document.getElementById('card-media'),
        cardChoiceOverlay: document.getElementById('card-choice-overlay'),
        cardChoiceText: document.getElementById('card-choice-text'),
        btnChoiceLeft: document.getElementById('btn-choice-left'),
        btnChoiceRight: document.getElementById('btn-choice-right'),
        btnLeftText: document.getElementById('btn-left-text'),
        btnRightText: document.getElementById('btn-right-text'),
        feedbackOverlay: document.getElementById('feedback-overlay'),
        feedbackText: document.getElementById('feedback-text'),

        // Game Over
        gameoverBadge: document.getElementById('gameover-badge'),
        gameoverMedia: document.getElementById('gameover-media'),
        gameoverTitle: document.getElementById('gameover-title'),
        gameoverText: document.getElementById('gameover-text'),
        gameoverTurns: document.getElementById('gameover-turns'),
        gameoverNewRecord: document.getElementById('gameover-new-record'),
        btnRetry: document.getElementById('btn-retry'),
        btnShare: document.getElementById('btn-share'),
        btnGameoverEndings: document.getElementById('btn-gameover-endings'),

        // Galería de finales
        btnEndingsBack: document.getElementById('btn-endings-back'),
        endingsProgress: document.getElementById('endings-progress'),
        endingsGrid: document.getElementById('endings-grid'),
        btnResetProgress: document.getElementById('btn-reset-progress'),

        // Error
        errorMessage: document.getElementById('error-message'),
        btnReload: document.getElementById('btn-reload'),

        // Modales y avisos
        modalEnding: document.getElementById('modal-ending'),
        modalEndingMedia: document.getElementById('modal-ending-media'),
        modalEndingTitle: document.getElementById('modal-ending-title'),
        modalEndingText: document.getElementById('modal-ending-text'),
        btnModalEndingClose: document.getElementById('btn-modal-ending-close'),
        modalConfirmReset: document.getElementById('modal-confirm-reset'),
        btnCancelReset: document.getElementById('btn-cancel-reset'),
        btnConfirmReset: document.getElementById('btn-confirm-reset'),
        toast: document.getElementById('toast')
    };

    // Promesa activa si se está mostrando el feedback de una carta
    let resolverFeedbackActivo = null;

    /* ------------------------------------------------------------------------
       4. UTILIDADES SEGURAS
       ------------------------------------------------------------------------ */

    /** Recorta un número entre un mínimo y un máximo (por defecto 0 y 100). */
    function recortar(valor, min = 0, max = 100) {
        return Math.max(min, Math.min(max, valor));
    }

    /** Devuelve "turno" en singular o "turnos" en plural. */
    function etiquetaTurnos(cantidad) {
        return `${cantidad} ${cantidad === 1 ? 'turno' : 'turnos'}`;
    }

    /** Asegura rutas relativas compatibles con GitHub Pages (/repositorio/). */
    function normalizarRutaImagen(ruta) {
        if (typeof ruta !== 'string' || !ruta.trim()) return '';
        const limpia = ruta.trim();
        if (/^(https?:|data:|blob:|\.?\/)/i.test(limpia)) {
            return limpia;
        }
        return `./${limpia}`;
    }

    /** Baraja una copia del array usando el algoritmo Fisher-Yates. */
    function barajarFisherYates(lista) {
        const copia = [...lista];
        for (let i = copia.length - 1; i > 0; i -= 1) {
            const j = Math.floor(Math.random() * (i + 1));
            [copia[i], copia[j]] = [copia[j], copia[i]];
        }
        return copia;
    }

    /** Espera un tiempo en milisegundos. */
    function esperar(ms) {
        return new Promise((resolve) => window.setTimeout(resolve, ms));
    }

    /**
     * Renderiza una imagen grande con respaldo automático (color + emoji).
     * Si el archivo no existe todavía en img/, no se ve ningún icono roto.
     */
    function renderizarImagenConFallback(contenedor, { ruta, alt, emoji, color }) {
        contenedor.textContent = '';
        contenedor.style.setProperty('--fallback-color', color || '#334155');

        const fallback = document.createElement('div');
        fallback.className = 'img-fallback';
        fallback.setAttribute('aria-hidden', 'true');

        const emojiSpan = document.createElement('span');
        emojiSpan.className = 'img-fallback-emoji';
        emojiSpan.textContent = emoji || '🃏';
        fallback.appendChild(emojiSpan);
        contenedor.appendChild(fallback);

        const rutaFinal = normalizarRutaImagen(ruta);
        if (!rutaFinal) return;

        const img = document.createElement('img');
        img.className = 'card-img';
        img.alt = alt || '';
        img.draggable = false;
        img.decoding = 'async';

        // Registramos load/error ANTES de asignar src para no perder eventos cacheados
        img.addEventListener('load', () => {
            img.classList.add('is-loaded');
        });

        img.addEventListener('error', () => {
            // Eliminamos la etiqueta rota y dejamos visible solo el fallback estilizado
            img.remove();
        });

        img.src = rutaFinal;
        contenedor.appendChild(img);
    }

    /** Muestra un aviso temporal en la parte inferior sin bloquear el juego. */
    function mostrarToast(texto, duracionMs = 2400) {
        if (!texto) return;
        if (estado.timerToast) {
            window.clearTimeout(estado.timerToast);
            estado.timerToast = null;
        }

        dom.toast.textContent = texto;
        dom.toast.hidden = false;

        estado.timerToast = window.setTimeout(() => {
            dom.toast.hidden = true;
            estado.timerToast = null;
        }, duracionMs);
    }

    /* ------------------------------------------------------------------------
       5. NAVEGACIÓN ENTRE PANTALLAS Y MODALES
       ------------------------------------------------------------------------ */
    function irAPantalla(nombre) {
        // Si salimos de "intro" por cualquier motivo, cancelamos sus temporizadores
        if (estado.pantalla === 'intro' && nombre !== 'intro') {
            limpiarEstadoIntro();
        }

        estado.pantalla = nombre;
        for (const [clave, elemento] of Object.entries(dom.vistas)) {
            elemento.hidden = clave !== nombre;
        }
    }

    function hayModalAbierto() {
        return !dom.modalEnding.hidden || !dom.modalConfirmReset.hidden;
    }

    function cerrarModales() {
        dom.modalEnding.hidden = true;
        dom.modalConfirmReset.hidden = true;
    }

    /* ------------------------------------------------------------------------
       6. PERSISTENCIA EN LOCALSTORAGE
       ------------------------------------------------------------------------ */
    function cargarProgreso() {
        try {
            const guardado = window.localStorage.getItem(CLAVE_GUARDADO);
            if (!guardado) return;

            const parsed = JSON.parse(guardado);
            if (!parsed || typeof parsed !== 'object') return;

            estado.progreso = {
                recordTurnos: Number.isInteger(parsed.recordTurnos) && parsed.recordTurnos > 0
                    ? parsed.recordTurnos
                    : 0,
                finalesDesbloqueados: Array.isArray(parsed.finalesDesbloqueados)
                    ? [...new Set(parsed.finalesDesbloqueados.filter((id) => typeof id === 'string'))]
                    : [],
                partidasJugadas: Number.isInteger(parsed.partidasJugadas) && parsed.partidasJugadas > 0
                    ? parsed.partidasJugadas
                    : 0,
                introVista: Boolean(parsed.introVista)
            };
        } catch (_) {
            // Si el navegador bloquea localStorage o el JSON está corrupto, seguimos sin bloquear
            console.warn('[Guardado] No se pudo leer localStorage; se usará progreso vacío.');
        }
    }

    function guardarProgreso() {
        try {
            window.localStorage.setItem(CLAVE_GUARDADO, JSON.stringify(estado.progreso));
        } catch (_) {
            console.warn('[Guardado] No se pudo escribir en localStorage.');
        }
    }

    /**
     * Reinicia récord, partidas y finales desbloqueados.
     * Mantiene "introVista" intacto para no forzar de nuevo la intro automática
     * (el botón "Ver intro" en inicio siempre permite repetirla).
     */
    function reiniciarProgreso() {
        estado.progreso = {
            recordTurnos: 0,
            finalesDesbloqueados: [],
            partidasJugadas: 0,
            introVista: estado.progreso.introVista
        };
        guardarProgreso();
        actualizarResumenInicio();
        renderizarGaleriaFinales();
        cerrarModales();
        mostrarToast('Progreso reiniciado');
    }

    /** Cuenta solo los finales desbloqueados que existen actualmente en el JSON. */
    function contarFinalesValidos() {
        const validos = estado.clavesFinalesOrdenadas;
        return estado.progreso.finalesDesbloqueados.filter((id) => validos.includes(id)).length;
    }

    /* ------------------------------------------------------------------------
       7. CARGA Y VALIDACIÓN AUTOMÁTICA DE data/cartas.json
       ------------------------------------------------------------------------ */
    function esObjetoPlano(valor) {
        return Boolean(valor) && typeof valor === 'object' && !Array.isArray(valor);
    }

    /**
     * Comprueba la estructura de cartas.json.
     * - Si faltan bloques esenciales, lanza un Error para mostrar la pantalla de error.
     * - Si hay despistes de contenido (IDs rotos, finales que faltan…), avisa con console.warn.
     */
    function validarDatos(datos) {
        if (!esObjetoPlano(datos)) {
            throw new Error('La raíz de data/cartas.json debe ser un objeto JSON.');
        }
        if (!esObjetoPlano(datos.meta) || typeof datos.meta.titulo !== 'string') {
            throw new Error('Falta "meta.titulo" en data/cartas.json.');
        }
        if (!Array.isArray(datos.barras) || datos.barras.length === 0) {
            throw new Error('Falta el array "barras" en data/cartas.json.');
        }
        if (!esObjetoPlano(datos.personajes)) {
            throw new Error('Falta el diccionario "personajes" en data/cartas.json.');
        }
        if (!Array.isArray(datos.cartas) || datos.cartas.length === 0) {
            throw new Error('Falta el array "cartas" o está vacío en data/cartas.json.');
        }
        if (!esObjetoPlano(datos.finales)) {
            throw new Error('Falta el diccionario "finales" en data/cartas.json.');
        }

        // --- Advertencias opcionales de la intro ---
        if (datos.meta.intro !== undefined) {
            if (!Array.isArray(datos.meta.intro)) {
                console.warn('[Validador] El campo "meta.intro" debería ser un array de textos.');
            } else if (datos.meta.intro.some((f) => typeof f !== 'string')) {
                console.warn('[Validador] Todos los elementos de "meta.intro" deberían ser cadenas de texto.');
            }
        }
        if (datos.meta.texto_skip !== undefined && typeof datos.meta.texto_skip !== 'string') {
            console.warn('[Validador] El campo "meta.texto_skip" debería ser una cadena de texto.');
        }
        if (datos.meta.boton_ver_intro !== undefined && typeof datos.meta.boton_ver_intro !== 'string') {
            console.warn('[Validador] El campo "meta.boton_ver_intro" debería ser una cadena de texto.');
        }
        if (datos.meta.imagen_portada !== undefined && typeof datos.meta.imagen_portada !== 'string') {
            console.warn('[Validador] El campo "meta.imagen_portada" debería ser una ruta de texto.');
        }

        // --- Advertencias silenciosas para facilitar la edición ---
        if (datos.barras.length !== 3) {
            console.warn(`[Validador] Se esperaban 3 barras en "barras", pero hay ${datos.barras.length}.`);
        }

        const idsBarras = new Set();
        for (const barra of datos.barras) {
            if (!barra || typeof barra.id !== 'string' || !barra.id.trim()) {
                console.warn('[Validador] Hay una barra sin campo "id" válido:', barra);
                continue;
            }
            if (idsBarras.has(barra.id)) {
                console.warn(`[Validador] ID de barra duplicado: "${barra.id}".`);
            }
            if (barra.imagen !== undefined && typeof barra.imagen !== 'string') {
                console.warn(`[Validador] El campo "imagen" de la barra "${barra.id}" debería ser una ruta de texto.`);
            }
            idsBarras.add(barra.id);
        }

        // Recogemos IDs de cartas y detectamos duplicados
        const idsCartas = new Set();
        let cartasEnMazo = 0;

        for (const carta of datos.cartas) {
            if (!carta || typeof carta.id !== 'string' || !carta.id.trim()) {
                console.warn('[Validador] Hay una carta sin campo "id" válido:', carta);
                continue;
            }
            if (idsCartas.has(carta.id)) {
                console.warn(`[Validador] ID de carta duplicado: "${carta.id}".`);
            }
            idsCartas.add(carta.id);

            if (carta.en_mazo !== false) {
                cartasEnMazo += 1;
            }
        }

        if (cartasEnMazo === 0) {
            console.warn('[Validador] Ninguna carta tiene "en_mazo" activo (todas están en false).');
        }

        // Comprobamos referencias de cada carta: personaje, barras y "siguiente"
        for (const carta of datos.cartas) {
            if (!carta || typeof carta !== 'object') continue;

            if (!Object.prototype.hasOwnProperty.call(datos.personajes, carta.personaje)) {
                console.warn(`[Validador] La carta "${carta.id}" usa el personaje inexistente "${carta.personaje}".`);
            }

            for (const lado of ['izq', 'drcha']) {
                const opcion = carta[lado];
                if (!esObjetoPlano(opcion)) {
                    console.warn(`[Validador] A la carta "${carta.id}" le falta el objeto "${lado}".`);
                    continue;
                }
                if (typeof opcion.texto !== 'string' || !opcion.texto.trim()) {
                    console.warn(`[Validador] La opción "${lado}" de "${carta.id}" no tiene "texto".`);
                }
                if (esObjetoPlano(opcion.operacion)) {
                    for (const idBarra of Object.keys(opcion.operacion)) {
                        if (!idsBarras.has(idBarra)) {
                            console.warn(`[Validador] La carta "${carta.id}" (${lado}) modifica la barra desconocida "${idBarra}".`);
                        }
                    }
                } else {
                    console.warn(`[Validador] La opción "${lado}" de "${carta.id}" no tiene objeto "operacion".`);
                }

                if (opcion.siguiente !== undefined && opcion.siguiente !== null && opcion.siguiente !== '') {
                    if (!idsCartas.has(opcion.siguiente)) {
                        console.warn(`[Validador] La carta "${carta.id}" (${lado}) apunta a "siguiente": "${opcion.siguiente}", pero no existe.`);
                    }
                }
            }
        }

        // Comprobamos que existan los 6 finales (<id_barra>_0 y <id_barra>_100)
        for (const idBarra of idsBarras) {
            for (const extremo of ['0', '100']) {
                const idFinal = `${idBarra}_${extremo}`;
                if (!Object.prototype.hasOwnProperty.call(datos.finales, idFinal)) {
                    console.warn(`[Validador] Falta el final obligatorio "${idFinal}" en "finales".`);
                }
            }
        }
    }

    function prepararIndices(datos) {
        estado.datos = datos;
        estado.mapaCartas = new Map();

        for (const carta of datos.cartas) {
            if (carta && typeof carta.id === 'string' && !estado.mapaCartas.has(carta.id)) {
                estado.mapaCartas.set(carta.id, carta);
            }
        }

        // Ordenamos los finales según el array de barras: _0 y _100 de cada una
        const orden = [];
        for (const barra of datos.barras) {
            for (const sufijo of ['_0', '_100']) {
                const idFinal = `${barra.id}${sufijo}`;
                if (Object.prototype.hasOwnProperty.call(datos.finales, idFinal)) {
                    orden.push(idFinal);
                }
            }
        }
        // Si alguien añade un final extra en el JSON, también lo incluimos
        for (const idExtra of Object.keys(datos.finales)) {
            if (!orden.includes(idExtra)) {
                orden.push(idExtra);
            }
        }
        estado.clavesFinalesOrdenadas = orden;
    }

    async function cargarDatos() {
        let respuesta;
        try {
            // cache: 'no-cache' facilita editar cartas.json y ver cambios al recargar
            respuesta = await fetch(RUTA_JSON, { cache: 'no-cache' });
        } catch (err) {
            const detalle = window.location.protocol === 'file:'
                ? 'Se detectó apertura mediante file://. '
                : '';
            throw new Error(`${detalle}No se pudo leer ${RUTA_JSON} (${err.message}).`);
        }

        if (!respuesta.ok) {
            throw new Error(`No se encontró ${RUTA_JSON} (HTTP ${respuesta.status}).`);
        }

        let datos;
        try {
            datos = await respuesta.json();
        } catch (err) {
            throw new Error(`El archivo ${RUTA_JSON} tiene un error de sintaxis JSON (${err.message}).`);
        }

        validarDatos(datos);
        prepararIndices(datos);
    }

    /* ------------------------------------------------------------------------
       8. INTRODUCCIÓN CINEMATOGRÁFICA (secuencia, skip y avance rápido)
       ------------------------------------------------------------------------ */

    /** Devuelve las frases válidas (no vacías) de meta.intro. */
    function obtenerFrasesIntro() {
        const lista = estado.datos?.meta?.intro;
        if (!Array.isArray(lista)) return [];
        return lista
            .filter((item) => typeof item === 'string')
            .map((item) => item.trim())
            .filter((item) => item.length > 0);
    }

    /** Decide si la intro debe reproducirse automáticamente al entrar. */
    function debeMostrarIntroAutomatica() {
        if (obtenerFrasesIntro().length === 0) return false;
        if (obtenerRetoDeUrl()) return false;
        if (estado.progreso.introVista === true) return false;
        return true;
    }

    /** Calcula una pausa cómoda para cada frase (un poco más larga si tiene mucho texto). */
    function calcularDuracionFraseIntro(texto) {
        const caracteresExtra = Math.max(0, texto.length - 40);
        const extraMs = Math.min(
            DURACION_INTRO_MAX_EXTRA_MS,
            caracteresExtra * DURACION_INTRO_EXTRA_CARACTER_MS
        );
        return DURACION_INTRO_FRASE_MS + extraMs;
    }

    /** Cancela el temporizador actual de la intro si existe. */
    function limpiarTimerIntro() {
        if (estado.intro.timer !== null) {
            window.clearTimeout(estado.intro.timer);
            estado.intro.timer = null;
        }
    }

    /** Detiene por completo la intro e invalida cualquier temporizador antiguo. */
    function limpiarEstadoIntro() {
        limpiarTimerIntro();
        estado.intro.token += 1;
        estado.intro.activa = false;
        estado.intro.saliendo = false;
        dom.vistas.intro.classList.remove('is-exiting');
    }

    /** Programa un callback protegido por el token de ejecución actual. */
    function programarPasoIntro(token, ms, callback) {
        limpiarTimerIntro();
        estado.intro.timer = window.setTimeout(() => {
            estado.intro.timer = null;
            if (!estado.intro.activa || estado.intro.token !== token || estado.pantalla !== 'intro') {
                return;
            }
            callback();
        }, ms);
    }

    /** Dibuja los puntos discretos de progreso (uno por frase + uno para el título). */
    function renderizarPuntosIntro(indiceActual, totalFrases) {
        const totalPuntos = totalFrases + 1;
        dom.introDots.textContent = '';

        for (let i = 0; i < totalPuntos; i += 1) {
            const punto = document.createElement('span');
            punto.className = 'intro-dot';
            if (i < indiceActual) {
                punto.classList.add('is-done');
            } else if (i === indiceActual) {
                punto.classList.add('is-active');
            }
            dom.introDots.appendChild(punto);
        }
    }

    /** Guarda introVista: true sin tocar récord, finales ni partidas jugadas. */
    function marcarIntroVista() {
        if (!estado.progreso.introVista) {
            estado.progreso.introVista = true;
            guardarProgreso();
        }
    }

    /** Muestra la frase indicada o la revelación final de meta.titulo. */
    function mostrarPasoIntro(indice) {
        if (!estado.intro.activa) return;

        limpiarTimerIntro();
        const token = ++estado.intro.token;
        estado.intro.indice = indice;
        estado.intro.saliendo = false;
        dom.vistas.intro.classList.remove('is-exiting');

        const { frases } = estado.intro;
        const total = frases.length;
        const esTitulo = indice >= total;
        const msFadeOut = prefiereMenosMovimiento ? DURACION_INTRO_REDUCED_MS : DURACION_INTRO_FADE_OUT_MS;

        renderizarPuntosIntro(indice, total);

        if (!esTitulo) {
            const texto = frases[indice];

            dom.introTitleWrap.hidden = true;
            dom.introTitleWrap.classList.remove('is-visible', 'is-leaving');

            dom.introPhrase.hidden = false;
            dom.introPhrase.classList.remove('is-visible', 'is-leaving');
            dom.introPhrase.textContent = texto;
            // Forzamos reflow para reiniciar suavemente la transición de entrada en cada frase
            void dom.introPhrase.offsetWidth;
            dom.introPhrase.classList.add('is-visible');

            const duracion = calcularDuracionFraseIntro(texto);
            programarPasoIntro(token, duracion, () => {
                dom.introPhrase.classList.remove('is-visible');
                dom.introPhrase.classList.add('is-leaving');

                programarPasoIntro(token, msFadeOut, () => {
                    mostrarPasoIntro(indice + 1);
                });
            });
        } else {
            dom.introPhrase.hidden = true;
            dom.introPhrase.classList.remove('is-visible', 'is-leaving');

            dom.introTitleWrap.hidden = false;
            dom.introTitleWrap.classList.remove('is-visible', 'is-leaving');
            dom.introTitle.textContent = estado.datos.meta.titulo;
            void dom.introTitleWrap.offsetWidth;
            dom.introTitleWrap.classList.add('is-visible');

            programarPasoIntro(token, DURACION_INTRO_TITULO_MS, () => {
                finalizarIntro({ inmediato: false });
            });
        }
    }

    /**
     * Termina la intro y lleva a "start".
     * - inmediato = true: al saltar, pulsar Escape o tocar en el título final.
     * - inmediato = false: fundido suave automático al terminar el título.
     */
    function finalizarIntro({ inmediato = true } = {}) {
        marcarIntroVista();

        if (inmediato) {
            limpiarEstadoIntro();
            irAPantalla('start');
            return;
        }

        if (!estado.intro.activa || estado.intro.saliendo) return;
        limpiarTimerIntro();
        const token = ++estado.intro.token;
        estado.intro.saliendo = true;

        dom.introTitleWrap.classList.remove('is-visible');
        dom.introTitleWrap.classList.add('is-leaving');
        dom.vistas.intro.classList.add('is-exiting');

        const msSalida = prefiereMenosMovimiento ? DURACION_INTRO_REDUCED_MS : DURACION_INTRO_SALIDA_START_MS;
        programarPasoIntro(token, msSalida, () => {
            limpiarEstadoIntro();
            irAPantalla('start');
        });
    }

    /** Avanza manualmente a la siguiente frase (o sale a start si ya está en el título). */
    function avanzarIntro() {
        if (!estado.intro.activa || estado.pantalla !== 'intro') return;
        if (estado.intro.saliendo || estado.intro.indice >= estado.intro.frases.length) {
            finalizarIntro({ inmediato: true });
            return;
        }
        mostrarPasoIntro(estado.intro.indice + 1);
    }

    /** Inicia o repite la introducción cinematográfica desde el principio. */
    function iniciarIntro() {
        const frases = obtenerFrasesIntro();
        if (frases.length === 0) {
            irAPantalla('start');
            return;
        }

        limpiarEstadoIntro();
        const meta = estado.datos.meta;

        dom.btnIntroSkip.textContent = (typeof meta.texto_skip === 'string' && meta.texto_skip.trim())
            ? meta.texto_skip.trim()
            : 'Saltar intro';

        estado.intro.frases = frases;
        estado.intro.indice = 0;
        estado.intro.activa = true;
        estado.intro.saliendo = false;

        dom.introPhrase.textContent = '';
        dom.introPhrase.hidden = true;
        dom.introTitle.textContent = '';
        dom.introTitleWrap.hidden = true;
        dom.vistas.intro.classList.remove('is-exiting');

        // Evita que un botón de "start" conserve el foco al entrar en la intro
        if (document.activeElement && document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }

        irAPantalla('intro');
        mostrarPasoIntro(0);
    }

    /* ------------------------------------------------------------------------
       9. PANTALLA DE INICIO Y RETOS (#reto=...)
       ------------------------------------------------------------------------ */
    function obtenerRetoDeUrl() {
        const hash = window.location.hash || '';
        if (!hash.startsWith('#reto=')) return null;

        const crudo = hash.slice('#reto='.length).trim();
        if (!crudo) return null;

        let valor = crudo;
        try {
            valor = decodeURIComponent(crudo);
        } catch (_) {
            return null;
        }

        // Admite tanto #reto=12 como #reto=nombre-12
        if (/^\d+$/.test(valor)) {
            const turnos = Number.parseInt(valor, 10);
            return turnos > 0 ? { nombre: null, turnos } : null;
        }

        const match = valor.match(/^(.+)-(\d+)$/);
        if (match) {
            const nombre = match[1].trim();
            const turnos = Number.parseInt(match[2], 10);
            if (turnos > 0) {
                return { nombre: nombre || null, turnos };
            }
        }

        return null;
    }

    function actualizarBannerReto() {
        const reto = obtenerRetoDeUrl();
        if (!reto) {
            dom.challengeBanner.hidden = true;
            dom.challengeBanner.textContent = '';
            return;
        }

        const textoReto = reto.nombre
            ? `${reto.nombre} te ha retado a superar ${etiquetaTurnos(reto.turnos)}`
            : `Te han retado a superar ${etiquetaTurnos(reto.turnos)}`;

        dom.challengeBanner.textContent = textoReto;
        dom.challengeBanner.hidden = false;
    }

    function actualizarResumenInicio() {
        const totalFinales = estado.clavesFinalesOrdenadas.length;
        const desbloqueados = contarFinalesValidos();

        dom.startEndingsValue.textContent = `${desbloqueados}/${totalFinales}`;

        if (estado.progreso.recordTurnos > 0) {
            dom.startRecordValue.textContent = etiquetaTurnos(estado.progreso.recordTurnos);
            dom.startRecordChip.hidden = false;
        } else {
            dom.startRecordChip.hidden = true;
        }
    }

    function renderizarInicio() {
        const meta = estado.datos.meta;

        document.title = meta.titulo;
        dom.startTitle.textContent = meta.titulo;
        dom.startSubtitle.textContent = meta.subtitulo || '';
        dom.startSubtitle.hidden = !meta.subtitulo;

        // Imagen del héroe en portada (mismo componente de carta y fallback que el juego)
        const rutaPortada = normalizarRutaImagen(meta.imagen_portada);
        if (rutaPortada) {
            dom.startMedia.hidden = false;
            renderizarImagenConFallback(dom.startMedia, {
                ruta: rutaPortada,
                alt: meta.titulo,
                emoji: meta.emoji_portada || '🛋️',
                color: meta.color_portada || '#334155'
            });
        } else {
            dom.startMedia.textContent = '';
            dom.startMedia.hidden = true;
        }

        if (meta.version) {
            dom.startVersion.textContent = meta.version;
            dom.startVersion.hidden = false;
        } else {
            dom.startVersion.hidden = true;
        }

        dom.btnPlay.textContent = meta.boton_jugar || 'Jugar';

        // Mostramos "Ver intro" solo si meta.intro contiene al menos una frase
        const tieneIntro = obtenerFrasesIntro().length > 0;
        dom.btnWatchIntro.hidden = !tieneIntro;
        if (tieneIntro) {
            dom.btnWatchIntro.textContent = (typeof meta.boton_ver_intro === 'string' && meta.boton_ver_intro.trim())
                ? meta.boton_ver_intro.trim()
                : 'Ver intro';
        }

        actualizarBannerReto();
        actualizarResumenInicio();
    }

    /* ------------------------------------------------------------------------
       10. RENDERIZADO DE BARRAS E INDICADORES DE IMPACTO
       ------------------------------------------------------------------------ */
    function construirBarrasHeader() {
        dom.barsContainer.textContent = '';
        estado.domBarras.clear();

        for (const barra of estado.datos.barras) {
            const item = document.createElement('div');
            item.className = 'bar-item';

            // Puntito neutro superior (sin color verde/rojo)
            const dotSlot = document.createElement('div');
            dotSlot.className = 'bar-dot-slot';
            const dot = document.createElement('span');
            dot.className = 'bar-dot';
            dot.dataset.impacto = 'none';
            dot.setAttribute('aria-hidden', 'true');
            dotSlot.appendChild(dot);

            // Icono de la barra: admite imagen opcional con respaldo automático de emoji
            const icon = document.createElement('div');
            icon.className = 'bar-icon';
            icon.setAttribute('aria-hidden', 'true');

            const emojiFallback = document.createElement('span');
            emojiFallback.className = 'bar-icon-emoji';
            emojiFallback.textContent = barra.icono || '•';
            icon.appendChild(emojiFallback);

            const rutaIcono = normalizarRutaImagen(barra.imagen);
            if (rutaIcono) {
                const img = document.createElement('img');
                img.className = 'bar-icon-img';
                img.alt = '';
                img.draggable = false;
                img.decoding = 'async';

                img.addEventListener('load', () => {
                    img.classList.add('is-loaded');
                    // Ocultamos el emoji para que no se transparente detrás de PNG/WEBP/SVG
                    emojiFallback.hidden = true;
                });

                img.addEventListener('error', () => {
                    img.remove();
                });

                img.src = rutaIcono;
                icon.appendChild(img);
            }

            const track = document.createElement('div');
            track.className = 'bar-track';
            track.setAttribute('role', 'progressbar');
            track.setAttribute('aria-label', barra.nombre);
            track.setAttribute('aria-valuemin', '0');
            track.setAttribute('aria-valuemax', '100');

            const fill = document.createElement('div');
            fill.className = 'bar-fill';
            track.appendChild(fill);

            const label = document.createElement('span');
            label.className = 'bar-name';
            label.textContent = barra.nombre;

            item.appendChild(dotSlot);
            item.appendChild(icon);
            item.appendChild(track);
            item.appendChild(label);
            dom.barsContainer.appendChild(item);

            estado.domBarras.set(barra.id, { item, dot, track, fill });
        }
    }

    function actualizarVisualBarras() {
        for (const barra of estado.datos.barras) {
            const refs = estado.domBarras.get(barra.id);
            if (!refs) continue;

            const valorVisual = recortar(estado.barrasReales[barra.id], 0, 100);
            refs.fill.style.width = `${valorVisual}%`;
            refs.track.setAttribute('aria-valuenow', String(Math.round(valorVisual)));

            const estaCritica = valorVisual <= 15 || valorVisual >= 85;
            refs.item.classList.toggle('is-critical', estaCritica);
        }
    }

    /**
     * Enciende los puntos superiores según la operación de la opción indicada.
     * - |delta| >= 20 => punto grande
     * - 1 <= |delta| <= 19 => punto pequeño
     * - 0 o ausente => oculto
     */
    function actualizarIndicadoresImpacto(opcion) {
        for (const barra of estado.datos.barras) {
            const refs = estado.domBarras.get(barra.id);
            if (!refs) continue;

            const delta = opcion && esObjetoPlano(opcion.operacion)
                ? Number(opcion.operacion[barra.id] ?? 0)
                : 0;

            if (!Number.isFinite(delta) || delta === 0) {
                refs.dot.dataset.impacto = 'none';
            } else if (Math.abs(delta) >= 20) {
                refs.dot.dataset.impacto = 'grande';
            } else {
                refs.dot.dataset.impacto = 'pequeno';
            }
        }
    }

    function limpiarPreviewVisual() {
        actualizarIndicadoresImpacto(null);
        dom.cardChoiceOverlay.classList.remove('is-visible', 'side-left', 'side-right');
        dom.cardChoiceText.textContent = '';
        dom.cardUnderlay.style.transform = '';
        dom.cardUnderlay.style.opacity = '';
    }

    function mostrarPreviewLado(lado, opciones = {}) {
        if (!estado.cartaActual) return;
        const opcion = estado.cartaActual[lado];
        if (!opcion) return;

        dom.cardChoiceText.textContent = opcion.texto || '';
        dom.cardChoiceOverlay.classList.toggle('side-left', lado === 'izq');
        dom.cardChoiceOverlay.classList.toggle('side-right', lado === 'drcha');
        dom.cardChoiceOverlay.classList.add('is-visible');
        actualizarIndicadoresImpacto(opcion);

        // En hover de escritorio inclinamos levemente la carta hacia el lado elegido
        if (opciones.inclinarCarta) {
            const dir = lado === 'izq' ? -1 : 1;
            dom.cardActive.classList.remove('is-dragging');
            dom.cardActive.style.transform = `translate3d(${dir * 16}px, 2px, 0) rotate(${dir * 6}deg)`;
            dom.cardUnderlay.style.transform = 'scale(0.96) translateY(6px)';
            dom.cardUnderlay.style.opacity = '0.8';
        }
    }

    /* ------------------------------------------------------------------------
       11. LÓGICA DE MAZO, COLA DE CONSECUENCIAS Y MÁQUINA DE ESTADOS
       ------------------------------------------------------------------------ */
    function obtenerCartasBaseMazo() {
        const elegibles = estado.datos.cartas.filter((c) => c && c.en_mazo !== false);
        // Respaldo defensivo si un editor dejó todas las cartas en en_mazo: false
        return elegibles.length > 0 ? elegibles : [...estado.datos.cartas];
    }

    function rellenarYBarajarMazo() {
        const base = obtenerCartasBaseMazo();
        const nuevoMazo = barajarFisherYates(base);

        // Si hay más de 1 carta, evitamos que se repita justo la última que acaba de salir
        if (nuevoMazo.length > 1 && nuevoMazo[0].id === estado.ultimaCartaId) {
            const ultimoIdx = nuevoMazo.length - 1;
            [nuevoMazo[0], nuevoMazo[ultimoIdx]] = [nuevoMazo[ultimoIdx], nuevoMazo[0]];
        }

        estado.mazo = nuevoMazo;
    }

    function seleccionarSiguienteCarta() {
        let elegida = null;

        // 1. Buscar la primera carta encadenada que esté lista (turnosRestantes === 0)
        const idxLista = estado.colaPendientes.findIndex((item) => item.turnosRestantes === 0);
        if (idxLista !== -1) {
            const [item] = estado.colaPendientes.splice(idxLista, 1);
            elegida = estado.mapaCartas.get(item.id) || null;
        }

        // 2. Decrementar en 1 el resto de cartas pendientes (sin bajar de 0)
        for (const item of estado.colaPendientes) {
            if (item.turnosRestantes > 0) {
                item.turnosRestantes -= 1;
            }
        }

        // 3. Si no había ninguna lista en cola, sacar la siguiente del mazo normal
        if (!elegida) {
            if (estado.mazo.length === 0) {
                rellenarYBarajarMazo();
            }
            elegida = estado.mazo.shift() || null;
        }

        return elegida;
    }

    function comprobarGameOver() {
        let idFinalGanador = null;
        let mayorExceso = -1;

        // Recorremos en el orden exacto de "barras" para resolver empates de forma justa
        for (const barra of estado.datos.barras) {
            const valor = estado.barrasReales[barra.id];

            if (valor <= 0) {
                const exceso = 0 - valor;
                if (exceso > mayorExceso) {
                    mayorExceso = exceso;
                    idFinalGanador = `${barra.id}_0`;
                }
            } else if (valor >= 100) {
                const exceso = valor - 100;
                if (exceso > mayorExceso) {
                    mayorExceso = exceso;
                    idFinalGanador = `${barra.id}_100`;
                }
            }
        }

        return idFinalGanador;
    }

    function renderizarCarta(carta, conAnimacionEntrada = true) {
        estado.cartaActual = carta;
        estado.ultimaCartaId = carta.id;

        const personaje = estado.datos.personajes[carta.personaje] || {
            nombre: carta.personaje || 'Personaje',
            subtitulo: '',
            imagen: '',
            emoji_fallback: '❓',
            color: '#334155'
        };

        dom.turnCounter.textContent = `Turno ${estado.turno}`;
        dom.characterName.textContent = personaje.nombre;
        dom.characterSubtitle.textContent = personaje.subtitulo || '';
        dom.characterSubtitle.hidden = !personaje.subtitulo;
        dom.cardQuestion.textContent = carta.pregunta;

        // Usamos textContent siempre para que textos como <div> se vean literales
        dom.btnLeftText.textContent = carta.izq.texto;
        dom.btnRightText.textContent = carta.drcha.texto;

        dom.cardActive.setAttribute('aria-label', `${personaje.nombre}: ${carta.pregunta}`);
        dom.cardActive.style.setProperty('--fallback-color', personaje.color || '#334155');
        dom.cardActive.style.transform = '';
        dom.cardActive.style.opacity = '';
        dom.cardActive.classList.remove('is-dragging', 'is-entering');

        renderizarImagenConFallback(dom.cardMedia, {
            ruta: personaje.imagen,
            alt: personaje.nombre,
            emoji: personaje.emoji_fallback,
            color: personaje.color
        });

        limpiarPreviewVisual();

        if (conAnimacionEntrada && !prefiereMenosMovimiento) {
            // Forzamos un pequeño reflow para que la animación CSS pueda repetirse en cada turno
            void dom.cardActive.offsetWidth;
            dom.cardActive.classList.add('is-entering');
        }
    }

    function iniciarPartida() {
        cerrarModales();
        cancelarFeedback();
        cancelarArrastre();

        estado.barrasReales = {};
        for (const barra of estado.datos.barras) {
            const inicial = typeof barra.valor_inicial === 'number' && Number.isFinite(barra.valor_inicial)
                ? barra.valor_inicial
                : 50;
            estado.barrasReales[barra.id] = inicial;
        }

        estado.turno = 1;
        estado.colaPendientes = [];
        estado.ultimaCartaId = null;
        estado.bloqueado = false;

        estado.progreso.partidasJugadas += 1;
        guardarProgreso();

        rellenarYBarajarMazo();
        construirBarrasHeader();
        actualizarVisualBarras();

        irAPantalla('game');

        const primeraCarta = seleccionarSiguienteCarta();
        if (primeraCarta) {
            renderizarCarta(primeraCarta, true);
        }
    }

    /** Muestra el feedback breve y se cierra solo a los 1.8 s o si el usuario toca la pantalla. */
    function mostrarFeedback(texto) {
        return new Promise((resolve) => {
            dom.feedbackText.textContent = texto;
            dom.feedbackOverlay.hidden = false;

            let terminado = false;
            const timer = window.setTimeout(() => cerrar(), DURACION_FEEDBACK_MS);

            function cerrar() {
                if (terminado) return;
                terminado = true;
                window.clearTimeout(timer);
                dom.feedbackOverlay.hidden = true;
                dom.feedbackOverlay.removeEventListener('click', cerrar);
                resolverFeedbackActivo = null;
                resolve();
            }

            resolverFeedbackActivo = cerrar;
            dom.feedbackOverlay.addEventListener('click', cerrar);
        });
    }

    function cancelarFeedback() {
        if (resolverFeedbackActivo) {
            resolverFeedbackActivo();
        } else {
            dom.feedbackOverlay.hidden = true;
        }
    }

    async function animarSalidaCarta(lado) {
        const dir = lado === 'izq' ? -1 : 1;
        dom.cardActive.classList.remove('is-dragging', 'is-entering');
        dom.cardActive.style.transform = `translate3d(${dir * 145}%, 40px, 0) rotate(${dir * 24}deg)`;
        dom.cardActive.style.opacity = '0';
        dom.cardUnderlay.style.transform = 'scale(1) translateY(0)';
        dom.cardUnderlay.style.opacity = '1';

        await esperar(prefiereMenosMovimiento ? 90 : DURACION_SALIDA_MS);
    }

    /** Ejecuta la decisión elegida ('izq' o 'drcha') venga de swipe, botón o teclado. */
    async function aplicarDecision(lado) {
        if (estado.pantalla !== 'game' || estado.bloqueado || !estado.cartaActual || hayModalAbierto()) {
            return;
        }

        const opcion = estado.cartaActual[lado];
        if (!opcion) return;

        estado.bloqueado = true;
        cancelarArrastre();
        mostrarPreviewLado(lado, { inclinarCarta: false });

        // 1. Sumamos deltas (guardando valores reales sin recortar)
        if (esObjetoPlano(opcion.operacion)) {
            for (const [idBarra, deltaCrudo] of Object.entries(opcion.operacion)) {
                if (Object.prototype.hasOwnProperty.call(estado.barrasReales, idBarra)) {
                    const delta = Number(deltaCrudo);
                    if (Number.isFinite(delta)) {
                        estado.barrasReales[idBarra] += delta;
                    }
                }
            }
        }

        // 2. Actualizamos visualmente las barras recortadas entre 0 y 100
        actualizarVisualBarras();

        // 3. Si esta opción encadena una carta futura válida, la añadimos a la cola
        if (typeof opcion.siguiente === 'string' && estado.mapaCartas.has(opcion.siguiente)) {
            const yaEnCola = estado.colaPendientes.some((item) => item.id === opcion.siguiente);
            if (!yaEnCola) {
                const retrasoCrudo = Number(opcion.retraso ?? 0);
                const retraso = Number.isFinite(retrasoCrudo) ? Math.max(0, Math.floor(retrasoCrudo)) : 0;
                estado.colaPendientes.push({ id: opcion.siguiente, turnosRestantes: retraso });
            }
        }

        // 4. Comprobamos si alguna barra llegó a <= 0 o >= 100
        const idFinal = comprobarGameOver();

        // 5. Animación de salida lateral de la carta
        await animarSalidaCarta(lado);
        limpiarPreviewVisual();

        // Si el usuario volvió al inicio mientras animaba, abortamos con seguridad
        if (estado.pantalla !== 'game') return;

        // 6. Feedback opcional antes de avanzar o saltar al final
        if (typeof opcion.feedback === 'string' && opcion.feedback.trim() !== '') {
            await mostrarFeedback(opcion.feedback.trim());
            if (estado.pantalla !== 'game') return;
        }

        // 7. Resolver final o siguiente turno
        if (idFinal) {
            mostrarGameOver(idFinal);
        } else {
            estado.turno += 1;
            const siguiente = seleccionarSiguienteCarta();
            if (siguiente) {
                renderizarCarta(siguiente, true);
            }
            estado.bloqueado = false;
        }
    }

    /* ------------------------------------------------------------------------
       12. PANTALLA GAME OVER, COMPARTIR RETO Y GALERÍA
       ------------------------------------------------------------------------ */
    function mostrarGameOver(idFinal) {
        estado.bloqueado = false;

        const finalInfo = estado.datos.finales[idFinal] || {
            titulo: idFinal,
            texto: '',
            imagen: '',
            emoji_fallback: '🏁'
        };

        // Actualizamos récord
        const esNuevoRecord = estado.turno > estado.progreso.recordTurnos;
        if (esNuevoRecord) {
            estado.progreso.recordTurnos = estado.turno;
        }

        // Registramos el final si aún no estaba desbloqueado
        if (!estado.progreso.finalesDesbloqueados.includes(idFinal)) {
            estado.progreso.finalesDesbloqueados.push(idFinal);
        }

        guardarProgreso();
        actualizarResumenInicio();

        const total = estado.clavesFinalesOrdenadas.length;
        const desbloqueados = contarFinalesValidos();

        dom.gameoverBadge.textContent = `Final ${desbloqueados}/${total}`;
        dom.gameoverTitle.textContent = finalInfo.titulo;
        dom.gameoverText.textContent = finalInfo.texto || '';
        dom.gameoverTurns.textContent = etiquetaTurnos(estado.turno);
        dom.gameoverNewRecord.hidden = !esNuevoRecord;

        renderizarImagenConFallback(dom.gameoverMedia, {
            ruta: finalInfo.imagen,
            alt: finalInfo.titulo,
            emoji: finalInfo.emoji_fallback,
            color: '#1e293b'
        });

        irAPantalla('gameover');
    }

    function construirUrlReto(turnos) {
        const base = window.location.origin && window.location.origin !== 'null'
            ? `${window.location.origin}${window.location.pathname}`
            : window.location.href.split('#')[0];
        return `${base}#reto=${turnos}`;
    }

    async function copiarAlPortapapeles(texto) {
        if (navigator.clipboard && window.isSecureContext) {
            try {
                await navigator.clipboard.writeText(texto);
                return true;
            } catch (_) {
                // Caemos al método alternativo de textarea
            }
        }

        try {
            const textarea = document.createElement('textarea');
            textarea.value = texto;
            textarea.setAttribute('readonly', '');
            textarea.style.position = 'fixed';
            textarea.style.top = '-9999px';
            document.body.appendChild(textarea);
            textarea.select();
            const exito = document.execCommand('copy');
            textarea.remove();
            return exito;
        } catch (_) {
            return false;
        }
    }

    async function compartirReto() {
        const url = construirUrlReto(estado.turno);
        const texto = `He sobrevivido ${etiquetaTurnos(estado.turno)} en ${estado.datos.meta.titulo}. ¿Puedes superarlo?`;

        if (typeof navigator.share === 'function') {
            try {
                await navigator.share({
                    title: estado.datos.meta.titulo,
                    text: texto,
                    url
                });
                return;
            } catch (err) {
                // Si el usuario simplemente canceló la hoja de compartir, no mostramos error
                if (err && err.name === 'AbortError') return;
            }
        }

        const copiado = await copiarAlPortapapeles(url);
        mostrarToast(copiado ? 'Enlace copiado' : 'No se pudo copiar el enlace');
    }

    function abrirModalDetalleFinal(finalInfo) {
        renderizarImagenConFallback(dom.modalEndingMedia, {
            ruta: finalInfo.imagen,
            alt: finalInfo.titulo,
            emoji: finalInfo.emoji_fallback,
            color: '#1e293b'
        });
        dom.modalEndingTitle.textContent = finalInfo.titulo;
        dom.modalEndingText.textContent = finalInfo.texto || '';
        dom.modalEnding.hidden = false;
        dom.btnModalEndingClose.focus();
    }

    function renderizarGaleriaFinales() {
        const total = estado.clavesFinalesOrdenadas.length;
        const desbloqueadosSet = new Set(estado.progreso.finalesDesbloqueados);
        const desbloqueadosCount = contarFinalesValidos();

        dom.endingsProgress.textContent = `${desbloqueadosCount}/${total}`;
        dom.endingsGrid.textContent = '';

        for (const idFinal of estado.clavesFinalesOrdenadas) {
            const info = estado.datos.finales[idFinal];
            const desbloqueado = desbloqueadosSet.has(idFinal);

            const tarjeta = document.createElement(desbloqueado ? 'button' : 'div');
            tarjeta.className = `ending-item ${desbloqueado ? 'is-unlocked' : 'is-locked'}`;

            const thumb = document.createElement('div');
            thumb.className = 'ending-thumb';

            const titulo = document.createElement('span');
            titulo.className = 'ending-item-title';

            if (desbloqueado && info) {
                tarjeta.type = 'button';
                renderizarImagenConFallback(thumb, {
                    ruta: info.imagen,
                    alt: info.titulo,
                    emoji: info.emoji_fallback,
                    color: '#1e293b'
                });
                titulo.textContent = info.titulo;
                tarjeta.addEventListener('click', () => abrirModalDetalleFinal(info));
            } else {
                const mark = document.createElement('span');
                mark.className = 'ending-locked-mark';
                mark.textContent = '???';
                thumb.appendChild(mark);
                titulo.textContent = 'Bloqueado';
            }

            tarjeta.appendChild(thumb);
            tarjeta.appendChild(titulo);
            dom.endingsGrid.appendChild(tarjeta);
        }
    }

    function abrirGaleriaFinales(origen) {
        estado.pantallaAnteriorFinales = origen;
        renderizarGaleriaFinales();
        irAPantalla('endings');
    }

    /* ------------------------------------------------------------------------
       13. GESTOS SWIPE CON POINTER EVENTS (móvil + ratón sin romper scroll)
       ------------------------------------------------------------------------ */
    function obtenerUmbralDecision() {
        const ancho = dom.cardActive.offsetWidth || 280;
        return Math.max(65, Math.min(95, Math.round(ancho * 0.25)));
    }

    function cancelarArrastre() {
        if (estado.arrastre.activo && estado.arrastre.pointerId !== null) {
            try {
                if (dom.cardActive.hasPointerCapture(estado.arrastre.pointerId)) {
                    dom.cardActive.releasePointerCapture(estado.arrastre.pointerId);
                }
            } catch (_) {
                // Ignoramos si el navegador ya liberó el puntero
            }
        }

        estado.arrastre.activo = false;
        estado.arrastre.pointerId = null;
        estado.arrastre.dx = 0;
        dom.cardActive.classList.remove('is-dragging');
    }

    function alIniciarPuntero(event) {
        if (estado.pantalla !== 'game' || estado.bloqueado || !estado.cartaActual || hayModalAbierto()) {
            return;
        }
        // Con ratón, solo reaccionamos al botón principal (izquierdo)
        if (event.pointerType === 'mouse' && event.button !== 0) {
            return;
        }
        // Ignoramos un segundo dedo simultáneo
        if (estado.arrastre.activo) {
            return;
        }

        estado.arrastre.activo = true;
        estado.arrastre.pointerId = event.pointerId;
        estado.arrastre.startX = event.clientX;
        estado.arrastre.startY = event.clientY;
        estado.arrastre.dx = 0;

        dom.cardActive.classList.remove('is-entering');
        dom.cardActive.classList.add('is-dragging');

        try {
            dom.cardActive.setPointerCapture(event.pointerId);
        } catch (_) {
            // Algunos navegadores antiguos o eventos sintéticos no admiten captura
        }
    }

    function alMoverPuntero(event) {
        if (!estado.arrastre.activo || event.pointerId !== estado.arrastre.pointerId) {
            return;
        }

        const dx = event.clientX - estado.arrastre.startX;
        const dy = event.clientY - estado.arrastre.startY;
        estado.arrastre.dx = dx;

        // Movemos la carta con ligera rotación proporcional (±12°) y caída suave
        const progreso = recortar(dx / 180, -1.2, 1.2);
        const rotacion = recortar(progreso * ROTACION_MAX_GRADOS, -ROTACION_MAX_GRADOS, ROTACION_MAX_GRADOS);
        const desplazamientoY = Math.min(24, Math.abs(dx) * 0.08) + recortar(dy * 0.08, -10, 10);

        dom.cardActive.style.transform = `translate3d(${dx}px, ${desplazamientoY}px, 0) rotate(${rotacion}deg)`;

        const escalaFondo = Math.min(1, 0.94 + Math.abs(dx) / 1500);
        dom.cardUnderlay.style.transform = `scale(${escalaFondo}) translateY(${8 - Math.min(8, Math.abs(dx) / 20)}px)`;
        dom.cardUnderlay.style.opacity = String(Math.min(1, 0.65 + Math.abs(dx) / 360));

        if (Math.abs(dx) >= UMBRAL_PREVIEW_PX) {
            mostrarPreviewLado(dx < 0 ? 'izq' : 'drcha', { inclinarCarta: false });
        } else {
            dom.cardChoiceOverlay.classList.remove('is-visible', 'side-left', 'side-right');
            actualizarIndicadoresImpacto(null);
        }
    }

    function alSoltarOCancelarPuntero(event) {
        if (!estado.arrastre.activo || event.pointerId !== estado.arrastre.pointerId) {
            return;
        }

        const dxFinal = estado.arrastre.dx;
        const fueCancelado = event.type === 'pointercancel' || event.type === 'lostpointercapture';
        cancelarArrastre();

        const umbral = obtenerUmbralDecision();
        if (!fueCancelado && Math.abs(dxFinal) >= umbral) {
            aplicarDecision(dxFinal < 0 ? 'izq' : 'drcha');
        } else {
            // Vuelve al centro con transición suave
            dom.cardActive.style.transform = '';
            limpiarPreviewVisual();
        }
    }

    /* ------------------------------------------------------------------------
       14. EASTER EGG (5 CLICKS EN TÍTULO DE INICIO O CÓDIGO KONAMI)
       ------------------------------------------------------------------------ */
    function activarEasterEgg() {
        const mensaje = estado.datos?.meta?.easter_egg;
        if (typeof mensaje === 'string' && mensaje.trim() !== '') {
            mostrarToast(mensaje.trim(), 4200);
        }
    }

    function registrarClickTitulo() {
        const ahora = Date.now();
        if (ahora - estado.ultimoClickTitulo > VENTANA_EASTER_MS) {
            estado.easterClicks = 0;
        }
        estado.ultimoClickTitulo = ahora;
        estado.easterClicks += 1;

        if (estado.easterClicks >= CLICKS_EASTER_EGG) {
            estado.easterClicks = 0;
            activarEasterEgg();
        }
    }

    function procesarTeclaKonami(key) {
        const normalizada = key.length === 1 ? key.toLowerCase() : key;
        if (normalizada === SECUENCIA_KONAMI[estado.indiceKonami]) {
            estado.indiceKonami += 1;
            if (estado.indiceKonami === SECUENCIA_KONAMI.length) {
                estado.indiceKonami = 0;
                activarEasterEgg();
            }
        } else {
            estado.indiceKonami = normalizada === SECUENCIA_KONAMI[0] ? 1 : 0;
        }
    }

    /* ------------------------------------------------------------------------
       15. EVENTOS DE INTERFAZ Y TECLADO
       ------------------------------------------------------------------------ */
    function vincularEventos() {
        // Pantalla Intro
        dom.btnIntroSkip.addEventListener('click', (e) => {
            e.stopPropagation();
            finalizarIntro({ inmediato: true });
        });
        dom.introStage.addEventListener('click', (e) => {
            if (e.target.closest('#btn-intro-skip')) return;
            avanzarIntro();
        });

        // Pantalla Inicio (el easter egg sigue vinculado solo a #start-title)
        dom.startTitle.addEventListener('click', registrarClickTitulo);
        dom.btnPlay.addEventListener('click', iniciarPartida);
        dom.btnOpenEndings.addEventListener('click', () => abrirGaleriaFinales('start'));
        dom.btnWatchIntro.addEventListener('click', iniciarIntro);

        // Pantalla Juego
        dom.btnGameHome.addEventListener('click', () => {
            cancelarFeedback();
            cancelarArrastre();
            estado.bloqueado = false;
            actualizarResumenInicio();
            irAPantalla('start');
        });

        dom.btnChoiceLeft.addEventListener('click', () => aplicarDecision('izq'));
        dom.btnChoiceRight.addEventListener('click', () => aplicarDecision('drcha'));

        // Hover en escritorio (solo pointerType === 'mouse' para no dejar estado pegado en móviles)
        const configurarHoverBoton = (boton, lado) => {
            boton.addEventListener('pointerenter', (e) => {
                if (e.pointerType !== 'mouse' || estado.bloqueado || estado.arrastre.activo) return;
                mostrarPreviewLado(lado, { inclinarCarta: true });
            });
            boton.addEventListener('pointerleave', (e) => {
                if (e.pointerType !== 'mouse' || estado.bloqueado || estado.arrastre.activo) return;
                dom.cardActive.style.transform = '';
                limpiarPreviewVisual();
            });
        };

        configurarHoverBoton(dom.btnChoiceLeft, 'izq');
        configurarHoverBoton(dom.btnChoiceRight, 'drcha');

        // Eventos de arrastre en la carta
        dom.cardActive.addEventListener('pointerdown', alIniciarPuntero);
        dom.cardActive.addEventListener('pointermove', alMoverPuntero);
        dom.cardActive.addEventListener('pointerup', alSoltarOCancelarPuntero);
        dom.cardActive.addEventListener('pointercancel', alSoltarOCancelarPuntero);
        dom.cardActive.addEventListener('lostpointercapture', alSoltarOCancelarPuntero);

        // Pantalla Game Over
        dom.btnRetry.addEventListener('click', iniciarPartida);
        dom.btnShare.addEventListener('click', compartirReto);
        dom.btnGameoverEndings.addEventListener('click', () => abrirGaleriaFinales('gameover'));

        // Galería de finales
        dom.btnEndingsBack.addEventListener('click', () => {
            irAPantalla(estado.pantallaAnteriorFinales);
        });
        dom.btnResetProgress.addEventListener('click', () => {
            dom.modalConfirmReset.hidden = false;
            dom.btnCancelReset.focus();
        });

        // Modales
        dom.btnModalEndingClose.addEventListener('click', cerrarModales);
        dom.btnCancelReset.addEventListener('click', cerrarModales);
        dom.btnConfirmReset.addEventListener('click', reiniciarProgreso);

        for (const modal of [dom.modalEnding, dom.modalConfirmReset]) {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) cerrarModales();
            });
        }

        // Reintentar si hubo error cargando el JSON
        dom.btnReload.addEventListener('click', () => window.location.reload());

        // Actualizar banner si cambia el hash (#reto=...)
        window.addEventListener('hashchange', () => {
            actualizarBannerReto();
            if (estado.pantalla === 'intro' && obtenerRetoDeUrl()) {
                limpiarEstadoIntro();
                irAPantalla('start');
            }
        });

        // Controles de teclado en escritorio
        window.addEventListener('keydown', (e) => {
            // Cerrar modal con Escape
            if (hayModalAbierto()) {
                if (e.key === 'Escape') {
                    e.preventDefault();
                    cerrarModales();
                }
                return;
            }

            // Controles aislados exclusivamente para la vista "intro"
            if (estado.pantalla === 'intro') {
                if (e.key === 'Escape') {
                    e.preventDefault();
                    finalizarIntro({ inmediato: true });
                } else if (e.key === ' ' || e.key === 'Enter') {
                    // Si el botón "Saltar intro" tiene el foco, dejamos actuar a su clic nativo
                    if (document.activeElement === dom.btnIntroSkip) return;
                    e.preventDefault();
                    avanzarIntro();
                }
                return;
            }

            // Código Konami (funciona fuera de la intro cuando ya cargaron los datos)
            if (estado.datos) {
                procesarTeclaKonami(e.key);
            }

            // Si hay un feedback visible, Enter/Space/Escape permiten cerrarlo rápido
            if (!dom.feedbackOverlay.hidden) {
                if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
                    e.preventDefault();
                    cancelarFeedback();
                }
                return;
            }

            const tecla = e.key.toLowerCase();
            const focoEnBoton = document.activeElement && document.activeElement.tagName === 'BUTTON';

            if (estado.pantalla === 'start' && !focoEnBoton) {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    iniciarPartida();
                }
            } else if (estado.pantalla === 'gameover' && !focoEnBoton) {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    iniciarPartida();
                }
            } else if (estado.pantalla === 'game' && !estado.bloqueado) {
                if (e.key === 'ArrowLeft' || tecla === 'a') {
                    e.preventDefault();
                    aplicarDecision('izq');
                } else if (e.key === 'ArrowRight' || tecla === 'd') {
                    e.preventDefault();
                    aplicarDecision('drcha');
                }
            }
        });
    }

    /* ------------------------------------------------------------------------
       16. ARRANQUE DE LA APLICACIÓN
       ------------------------------------------------------------------------ */
    async function iniciarApp() {
        vincularEventos();
        cargarProgreso();

        try {
            await cargarDatos();
            renderizarInicio();
            if (debeMostrarIntroAutomatica()) {
                iniciarIntro();
            } else {
                irAPantalla('start');
            }
        } catch (error) {
            console.error('[Juego] Error al iniciar:', error);
            dom.errorMessage.textContent = error.message || 'Error desconocido al cargar data/cartas.json.';
            irAPantalla('error');
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', iniciarApp);
    } else {
        iniciarApp();
    }
})();
