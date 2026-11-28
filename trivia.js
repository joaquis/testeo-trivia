// =====================================
// CONFIGURACIÓN DE PROYECTOS (IDs reales de MusicBrainz)
// =====================================

const PROYECTOS = [
    { 
        mbid: "dd9836a7-2207-41c8-a056-7726925f7a06", // Charly García
        etapa: "CARRERA SOLISTA" 
    },
    { 
        mbid: "0c4c2a21-3874-4193-9567-64c806a5c79e", // Sui Generis
        etapa: "SUI GENERIS" 
    },
    { 
        mbid: "491c482c-5182-4a47-8b53-7745687a577b", // Serú Girán
        etapa: "SERÚ GIRÁN" 
    },
    { 
        mbid: "07882f9d-e386-4929-8872-8c7b887a7a26", // La Máquina de Hacer Pájaros
        etapa: "LA MÁQUINA DE HACER PÁJAROS" 
    }
];

let bancoDiscosAPI = [];
let preguntasJuego = [];
let indiceActual = 0;
let puntaje = 0;

// Elementos del DOM
const pantallaCargando = document.querySelector("#trivia-cargando");
const pantallaInicio = document.querySelector("#trivia-inicio");
const pantallaJuego = document.querySelector("#trivia-juego");
const pantallaResultado = document.querySelector("#trivia-resultado");

const btnComenzar = document.querySelector("#btn-comenzar");
const btnSiguiente = document.querySelector("#btn-siguiente");
const btnReiniciar = document.querySelector("#btn-reiniciar");

// =====================================
// 1. CONSUMO DE LA API (MusicBrainz + Cover Art Archive)
// =====================================

async function cargarDatosDesdeAPI() {
    try {
        const promesas = PROYECTOS.map(async (proyecto) => {
            // Pedimos los álbumes de estudio (release-groups) de cada banda/etapa
            const url = `https://musicbrainz.org/ws/2/release-group?artist=${proyecto.mbid}&type=album&fmt=json&limit=25`;
            
            const respuesta = await fetch(url, {
                headers: {
                    "Accept": "application/json"
                }
            });

            if (!respuesta.ok) throw new Error("Fallo en respuesta de MusicBrainz");
            const datos = await respuesta.json();

            // Filtramos solo discos oficiales con fecha válida (sin compilados ni en vivo)
            return datos["release-groups"]
                .filter(disco => {
                    const tieneFecha = disco["first-release-date"] && disco["first-release-date"].length >= 4;
                    const esEstudio = !disco["secondary-types"] || disco["secondary-types"].length === 0;
                    return tieneFecha && esEstudio;
                })
                .map(disco => ({
                    id: disco.id,
                    album: disco.title,
                    anio: parseInt(disco["first-release-date"].substring(0, 4)),
                    etapa: proyecto.etapa,
                    // URL directa de portada desde Cover Art Archive
                    portada: `https://coverartarchive.org/release-group/${disco.id}/front-500`
                }));
        });

        const resultados = await Promise.all(promesas);
        bancoDiscosAPI = resultados.flat();

        // Eliminamos duplicados por título
        bancoDiscosAPI = bancoDiscosAPI.filter((item, index, self) =>
            index === self.findIndex((t) => t.album.toLowerCase() === item.album.toLowerCase())
        );

        if (bancoDiscosAPI.length < 4) {
            throw new Error("Pocos discos recuperados");
        }

        pantallaCargando.style.display = "none";
        pantallaInicio.style.display = "block";

    } catch (error) {
        console.error("Error al conectar con MusicBrainz:", error);
        pantallaCargando.innerHTML = `
            <p class="etiqueta">ERROR DE CONEXIÓN</p>
            <h2>NO SE PUDO CARGAR LA API</h2>
            <p class="trivia-texto mx-auto">Hubo un problema al consultar MusicBrainz. Intentá recargar la página en unos segundos.</p>
        `;
    }
}

// =====================================
// 2. GENERADOR DINÁMICO DE PREGUNTAS
// =====================================

function generarPreguntas(cantidad = 10) {
    const mezclados = [...bancoDiscosAPI].sort(() => Math.random() - 0.5);
    const seleccion = mezclados.slice(0, cantidad);

    const todosLosAlbumes = [...new Set(bancoDiscosAPI.map(d => d.album))];
    const todasLasEtapas = ["CARRERA SOLISTA", "SUI GENERIS", "SERÚ GIRÁN", "LA MÁQUINA DE HACER PÁJAROS"];

    return seleccion.map((item, idx) => {
        const tipoPregunta = idx % 3;

        // TIPO 0: ¿A qué proyecto/etapa pertenece este álbum?
        if (tipoPregunta === 0) {
            return {
                etapa: "ETAPAS DE CHARLY",
                pregunta: `¿A qué proyecto o etapa pertenece el álbum "${item.album}"?`,
                imagen: null,
                correcta: item.etapa,
                opciones: mezclarArray([...todasLasEtapas])
            };
        }

        // TIPO 1: ¿En qué año se lanzó este disco?
        if (tipoPregunta === 1) {
            const aniosFalsos = generarAniosFalsos(item.anio);
            return {
                etapa: item.etapa,
                pregunta: `¿En qué año fue publicado el disco "${item.album}"?`,
                imagen: item.portada,
                correcta: String(item.anio),
                opciones: mezclarArray([String(item.anio), ...aniosFalsos])
            };
        }

        // TIPO 2: Reconocer el álbum por su portada
        const distractores = obtenerDistractores(todosLosAlbumes, item.album, 3);
        return {
            etapa: item.etapa,
            pregunta: "¿A qué álbum de Charly García corresponde esta portada?",
            imagen: item.portada,
            correcta: item.album,
            opciones: mezclarArray([item.album, ...distractores])
        };
    });
}

function obtenerDistractores(lista, correcto, cantidad) {
    return lista
        .filter(opcion => opcion !== correcto)
        .sort(() => Math.random() - 0.5)
        .slice(0, cantidad);
}

function generarAniosFalsos(anioReal) {
    const offsets = [-3, -2, -1, 1, 2, 3, 4];
    const falsos = new Set();
    while (falsos.size < 3) {
        const randomOffset = offsets[Math.floor(Math.random() * offsets.length)];
        const candidato = anioReal + randomOffset;
        if (candidato >= 1972 && candidato <= 2024 && candidato !== anioReal) {
            falsos.add(String(candidato));
        }
    }
    return [...falsos];
}

function mezclarArray(arr) {
    return arr.sort(() => Math.random() - 0.5);
}

// =====================================
// 3. LÓGICA DE INTERFAZ Y JUEGO
// =====================================

function iniciarJuego() {
    puntaje = 0;
    indiceActual = 0;
    preguntasJuego = generarPreguntas(10);

    pantallaInicio.style.display = "none";
    pantallaResultado.style.display = "none";
    pantallaJuego.style.display = "block";

    mostrarPregunta();
}

function mostrarPregunta() {
    const actual = preguntasJuego[indiceActual];

    document.querySelector("#pregunta-numero").textContent = `PREGUNTA ${indiceActual + 1} / ${preguntasJuego.length}`;
    document.querySelector("#puntaje-actual").textContent = `PUNTAJE: ${puntaje}`;
    document.querySelector("#pregunta-etapa").textContent = actual.etapa;
    document.querySelector("#pregunta-texto").textContent = actual.pregunta;

    const feedback = document.querySelector("#feedback-texto");
    feedback.textContent = "";
    btnSiguiente.style.display = "none";

    // Manejo de portada opcional + fallback si un disco puntual no tiene tapa en el archivo
    const gridContenido = document.querySelector(".trivia-contenido-grid");
    const contenedorImg = document.querySelector("#trivia-imagen-contenedor");
    const imgElemento = document.querySelector("#trivia-imagen");

    if (actual.imagen) {
        imgElemento.src = actual.imagen;
        contenedorImg.style.display = "block";
        gridContenido.classList.remove("sin-imagen");

        imgElemento.onerror = () => {
            contenedorImg.style.display = "none";
            gridContenido.classList.add("sin-imagen");
            if (actual.pregunta.includes("esta portada")) {
                document.querySelector("#pregunta-texto").textContent = 
                    `¿Cuál de estos discos pertenece a la etapa ${actual.etapa} (${actual.correcta.length} letras)?`;
            }
        };
    } else {
        contenedorImg.style.display = "none";
        gridContenido.classList.add("sin-imagen");
    }

    // Renderizar botones de opciones
    const contenedorOpciones = document.querySelector("#opciones-contenedor");
    contenedorOpciones.innerHTML = "";

    actual.opciones.forEach(opcion => {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.classList.add("opcion-btn");
        boton.textContent = opcion;

        boton.addEventListener("click", () => verificarRespuesta(boton, opcion, actual.correcta));
        contenedorOpciones.appendChild(boton);
    });
}

function verificarRespuesta(botonSeleccionado, elegida, correcta) {
    const todosLosBotones = document.querySelectorAll(".opcion-btn");
    const feedback = document.querySelector("#feedback-texto");

    todosLosBotones.forEach(btn => {
        btn.disabled = true;
        if (btn.textContent === correcta) {
            btn.classList.add("correcta");
        }
    });

    if (elegida === correcta) {
        puntaje++;
        document.querySelector("#puntaje-actual").textContent = `PUNTAJE: ${puntaje}`;
        feedback.textContent = "¡Correcto!";
        feedback.style.color = "#8bd69b";
    } else {
        botonSeleccionado.classList.add("incorrecta");
        feedback.textContent = `Incorrecto. La respuesta era: ${correcta}`;
        feedback.style.color = "#ff7770";
    }

    btnSiguiente.textContent = indiceActual === preguntasJuego.length - 1
        ? "VER RESULTADOS ↗"
        : "SIGUIENTE PREGUNTA →";
    btnSiguiente.style.display = "inline-block";
}

function mostrarResultados() {
    pantallaJuego.style.display = "none";
    pantallaResultado.style.display = "block";

    document.querySelector("#puntaje-final").textContent = puntaje;

    const mensaje = document.querySelector("#resultado-mensaje");
    if (puntaje === 10) {
        mensaje.textContent = "Impecable. Conocés cada etapa de Charly de memoria, de Sui Generis a Say No More.";
    } else if (puntaje >= 7) {
        mensaje.textContent = "Gran puntaje. Tenés muy clara la historia y discografía de Charly García.";
    } else if (puntaje >= 4) {
        mensaje.textContent = "Buen intento, pero todavía quedan varios discos por repasar en la sección Discografía.";
    } else {
        mensaje.textContent = "Te recomendamos darte una vuelta por las secciones de cada banda y volver a intentarlo.";
    }
}

// Eventos
btnComenzar.addEventListener("click", iniciarJuego);
btnReiniciar.addEventListener("click", iniciarJuego);

btnSiguiente.addEventListener("click", () => {
    indiceActual++;
    if (indiceActual < preguntasJuego.length) {
        mostrarPregunta();
    } else {
        mostrarResultados();
    }
});

// Inicialización al cargar la página
cargarDatosDesdeAPI();