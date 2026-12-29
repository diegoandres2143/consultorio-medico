/* ============================================================
   Configuración global
   ============================================================ */
const CLAVE_BLOQUEO_EMAILJS = "emailjs_last_sent";
const DURACION_BLOQUEO_EMAILJS_MS = 10 * 60 * 1000;
const CLAVE_HISTORIAL_EMAILJS = "emailjs_history";

const SERVICIO_EMAILJS = "service_gj2tgfs";
const PLANTILLA_EMAILJS = "template_ehbtsbq";
const CLAVE_PUBLICA_EMAILJS = "wHVGO1UQp2atbsA-f";

/* ============================================================
   Estado en memoria (equivalente a los useState de React)
   ============================================================ */
let formulario = {
    nombre: "",
    email: "",
    telefono: "",
    motivo: "",
    otroMotivo: "",
    tema: "",
    mensaje: "",
};
let errores = {};
let enviado = false;         // hasSubmitted
let motivoTocado = false;    // motiveTouched
let consentimientoDatos = false;
let cargando = false;        // loading
let tokenRecaptcha = null;   // recaptcha
let tiempoBloqueo = 0;       // blockTime (ms)
let historial = [];          // history

/* ============================================================
   Utilidades
   ============================================================ */
function obtenerTiempoBloqueoRestante() {
    const ultimo = localStorage.getItem(CLAVE_BLOQUEO_EMAILJS);
    if (ultimo === null) return 0;
    const ultimoNum = Number(ultimo);
    if (!Number.isFinite(ultimoNum)) return 0;
    return Math.max(0, DURACION_BLOQUEO_EMAILJS_MS - (Date.now() - ultimoNum));
}

function escaparHtml(texto) {
    return String(texto)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

/* ============================================================
   Callbacks globales de reCAPTCHA
   ============================================================ */
window.onRecaptchaSuccess = function (token) {
    tokenRecaptcha = token;
    errores.recaptcha = null;
    mostrarErrores(errores);
};
window.onRecaptchaExpired = function () {
    tokenRecaptcha = null;
};

/* ============================================================
   Validación
   ============================================================ */
function validarFormulario() {
    const nuevosErrores = {};

    if (formulario.nombre && formulario.nombre.length < 3)
        nuevosErrores.nombre = "El nombre debe tener al menos 3 caracteres.";
    if (formulario.nombre && formulario.nombre.length > 50)
        nuevosErrores.nombre = "El nombre no debe superar 50 caracteres.";

    if (formulario.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(formulario.email))
        nuevosErrores.email = "Correo electrónico inválido.";
    if (formulario.email && formulario.email.length > 100)
        nuevosErrores.email = "El correo no debe superar 100 caracteres.";

    if (formulario.telefono && formulario.telefono.length < 7)
        nuevosErrores.telefono = "Teléfono inválido.";
    if (formulario.telefono && formulario.telefono.length > 15)
        nuevosErrores.telefono = "El teléfono no debe superar 15 dígitos.";

    if ((enviado || motivoTocado) && !formulario.motivo)
        nuevosErrores.motivo = "Selecciona un motivo.";
    if (formulario.motivo === "Otro" && !formulario.otroMotivo)
        nuevosErrores.otroMotivo = "Especifica el motivo.";
    if (formulario.otroMotivo && formulario.otroMotivo.length > 100)
        nuevosErrores.otroMotivo = "El motivo no debe superar 100 caracteres.";

    if (formulario.tema && formulario.tema.length < 3)
        nuevosErrores.tema = "Tema demasiado corto.";
    if (formulario.tema && formulario.tema.length > 100)
        nuevosErrores.tema = "El tema no debe superar 100 caracteres.";

    if (formulario.mensaje && formulario.mensaje.length < 10)
        nuevosErrores.mensaje = "El mensaje debe tener al menos 10 caracteres.";
    if (formulario.mensaje && formulario.mensaje.length > 500)
        nuevosErrores.mensaje = "El mensaje no debe superar 500 caracteres.";
    if (enviado && !consentimientoDatos)
        nuevosErrores.consentimientoDatos = "Debes aceptar el tratamiento de tus datos para enviar el mensaje.";

    return nuevosErrores;
}

function mostrarErrores(nuevosErrores) {
    // Limpiar todos los errores
    $(".error-campo").removeClass("visible").text("");
    $(".entrada, .consentimiento-checkbox").removeClass("error");

    Object.keys(nuevosErrores).forEach(function (campo) {
        const $error = $("#error-" + campo);
        if ($error.length) {
            $error.text(nuevosErrores[campo]).addClass("visible");
        }
        const $input = $('[name="' + campo + '"]');
        if ($input.length) $input.addClass("error");
    });
}

/* ============================================================
   Refresco de estado
   ============================================================ */
function refrescarFormulario() {
    errores = validarFormulario();
    mostrarErrores(errores);
}

function refrescarBloqueo() {
    tiempoBloqueo = obtenerTiempoBloqueoRestante();

    const $boton = $("#boton-enviar");
    const $aviso = $("#aviso-bloqueo");

    if (tiempoBloqueo > 0) {
        $boton.prop("disabled", true).addClass("opacity-50");
        const minutos = Math.floor(tiempoBloqueo / 60000);
        const segundos = Math.floor((tiempoBloqueo % 60000) / 1000);
        $aviso
            .show()
            .html(
                '<span>Debes esperar ' +
                minutos +
                " minuto(s) y " +
                segundos +
                " segundo(s) para enviar otro mensaje.</span>"
            );
    } else {
        $boton.prop("disabled", cargando);
        $aviso.hide().empty();
    }
}

/* ============================================================
   Historial
   ============================================================ */
function cargarHistorial() {
    const guardado = localStorage.getItem(CLAVE_HISTORIAL_EMAILJS);
    if (guardado) {
        try {
            historial = JSON.parse(guardado);
        } catch (e) {
            historial = [];
        }
    } else {
        historial = [];
    }
}

function renderizarHistorial() {
    const $contenido = $("#contenido-historial");
    if (historial.length === 0) {
        $contenido.html('<p style="color:#4b5563;">No has enviado mensajes en esta sesión.</p>');
        return;
    }
    let html = "<ul>";
    historial.forEach(function (msg, i) {
        html +=
            "<li>" +
            "<strong>Fecha:</strong> " + escaparHtml(msg.fecha || "") + "<br>" +
            "<strong>Nombre:</strong> " + escaparHtml(msg.nombre || "") + "<br>" +
            "<strong>Email:</strong> " + escaparHtml(msg.email || "") + "<br>" +
            "<strong>Teléfono:</strong> " + escaparHtml(msg.telefono || "") + "<br>" +
            "<strong>Motivo:</strong> " + escaparHtml(msg.motivo || "") + "<br>" +
            "<strong>Tema:</strong> " + escaparHtml(msg.tema || "") + "<br>" +
            "<strong>Mensaje:</strong> " + escaparHtml(msg.mensaje || "") +
            "</li>";
    });
    html += "</ul>";
    $contenido.html(html);
}

/* ============================================================
   Envío del formulario
   ============================================================ */
function enviarFormulario() {
    if (tiempoBloqueo > 0) {
        alert(
            "Ya enviaste un mensaje. Espera " +
            Math.ceil(tiempoBloqueo / 60000) +
            " minuto(s)."
        );
        return;
    }

    enviado = true;

    // Validación completa
    const nuevosErrores = {};
    if (!formulario.nombre || formulario.nombre.length < 3)
        nuevosErrores.nombre = "El nombre debe tener al menos 3 caracteres.";
    if (!formulario.email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(formulario.email))
        nuevosErrores.email = "Correo electrónico inválido.";
    if (!formulario.telefono || formulario.telefono.length < 7)
        nuevosErrores.telefono = "Teléfono inválido.";
    if (!formulario.motivo) nuevosErrores.motivo = "Selecciona un motivo.";
    if (formulario.motivo === "Otro" && !formulario.otroMotivo)
        nuevosErrores.otroMotivo = "Especifica el motivo.";
    if (!formulario.tema || formulario.tema.length < 3)
        nuevosErrores.tema = "Tema demasiado corto.";
    if (!formulario.mensaje || formulario.mensaje.length < 10)
        nuevosErrores.mensaje = "El mensaje debe tener al menos 10 caracteres.";
    if (!consentimientoDatos)
        nuevosErrores.consentimientoDatos = "Debes aceptar el tratamiento de tus datos para enviar el mensaje.";
    if (!tokenRecaptcha) nuevosErrores.recaptcha = "Completa el reCAPTCHA.";

    errores = nuevosErrores;
    mostrarErrores(errores);

    if (Object.keys(nuevosErrores).length > 0) return;

    cargando = true;
    $("#boton-enviar").text("Enviando...").prop("disabled", true);

    const parametros = {
        name: formulario.nombre,
        email: formulario.email,
        phone: formulario.telefono,
        motivo: formulario.motivo === "Otro" ? formulario.otroMotivo : formulario.motivo,
        subject: formulario.tema,
        message: formulario.mensaje,
        date: new Date().toLocaleString(),
    };

    emailjs
        .send(SERVICIO_EMAILJS, PLANTILLA_EMAILJS, parametros, {
            publicKey: CLAVE_PUBLICA_EMAILJS,
        })
        .then(function () {
            const ahora = Date.now();
            localStorage.setItem(CLAVE_BLOQUEO_EMAILJS, ahora.toString());

            // Guardar en historial
            const nuevoHistorial = historial.concat([
                Object.assign({}, formulario, { fecha: new Date().toLocaleString() }),
            ]);
            historial = nuevoHistorial;
            localStorage.setItem(CLAVE_HISTORIAL_EMAILJS, JSON.stringify(historial));

            alert(
                "¡Tu mensaje fue enviado correctamente! Puedes enviar otro mensaje en 10 minutos."
            );

            // Reset form
            formulario = {
                nombre: "",
                email: "",
                telefono: "",
                motivo: "",
                otroMotivo: "",
                tema: "",
                mensaje: "",
            };
            $("#formulario-contacto")[0].reset();
            enviado = false;
            motivoTocado = false;
            consentimientoDatos = false;
            tokenRecaptcha = null;
            if (window.grecaptcha) {
                try { grecaptcha.reset(); } catch (e) { }
            }
            mostrarErrores({});
            $("#grupo-otro-motivo").removeClass("visible");
        })
        .catch(function () {
            alert(
                "Hubo un error al enviar el mensaje. Por favor intenta de nuevo más tarde."
            );
        })
        .finally(function () {
            cargando = false;
            $("#boton-enviar").text("Enviar Mensaje").prop("disabled", false);
            refrescarBloqueo();
        });
}

/* ============================================================
   Inicialización
   ============================================================ */
$(document).ready(function () {
    /* ---- AOS ---- */
    if (window.AOS) AOS.init({ duration: 2000 });

    /* ---- Inicializar EmailJS ---- */
    if (window.emailjs) emailjs.init({ publicKey: CLAVE_PUBLICA_EMAILJS });

    /* ---- Menú móvil ---- */
    const $menuPrincipal = $("#menu-principal");
    const $navegacion = $("#navegacion");
    const $botonMenu = $("#boton-menu");
    const $iconoMenu = $botonMenu.find("i");

    function actualizarMenuMovil(abierto) {
        $menuPrincipal.toggleClass("abierto", abierto);
        $navegacion.toggleClass("menu-abierto", abierto);
        $botonMenu
            .attr("aria-expanded", abierto ? "true" : "false")
            .attr("aria-label", abierto ? "Cerrar menú" : "Abrir menú");
        $iconoMenu
            .toggleClass("fa-bars", !abierto)
            .toggleClass("fa-xmark", abierto);
    }

    $botonMenu.on("click", function () {
        actualizarMenuMovil(!$menuPrincipal.hasClass("abierto"));
    });
    $menuPrincipal.find(".menu-enlace").on("click", function () {
        const idDestino = this.hash.slice(1);
        const seccionDestino = document.getElementById(idDestino);
        if (seccionDestino) seccionDestino.classList.add("sin-animacion-navegacion");
        actualizarMenuMovil(false);
    });

    /* ---- Preguntas rotativas de dermatología ---- */
    const $rotadorPreguntas = $("#rotador-preguntas-dermatologicas");
    const reducirMovimiento = window.matchMedia
        && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if ($rotadorPreguntas.length && !reducirMovimiento) {
        if (typeof window.Typewriter !== "function") {
            console.error("No se pudo cargar TypewriterJS; se mostrará la pregunta inicial.");
        } else {
            const preguntasRotativas = [
                "¿Quieres saber más sobre el acné?",
                "¿Te gustaría conocer mejor tu piel?",
                "¿Te preguntas qué podrían ser esas manchitas?",
                "¿Quieres saber qué puede causar una infección en la piel?",
                "¿Tu piel se irrita, se reseca o te pica con frecuencia?",
                "¿Has notado que una mancha o lunar cambió de aspecto?",
                "¿El acné vuelve o no mejora con los cuidados que has probado?",
                "¿Tienes enrojecimiento o descamación que persiste?",
                "¿Tu piel se siente más sensible de lo habitual?",
                "¿Te gustaría saber qué cuidado podría ser adecuado para tu piel?",
                "¿Tienes una molestia recurrente que te gustaría revisar?",
                "¿Te sientes cansado con frecuencia y quieres comentarlo con un médico?",
            ];
            const velocidadEscrituraMs = 150;
            const velocidadBorradoMs = 65;
            const pausaEntrePalabrasMs = 160;
            const pausaEntrePreguntasMs = 3000;
            const typewriter = new window.Typewriter("#pregunta-dermatologica", {
                autoStart: false,
                loop: true,
                delay: velocidadEscrituraMs,
                deleteSpeed: velocidadBorradoMs,
                cursor: "|",
                cursorBlink: true,
                cursorClassName: "dermatologia-pregunta-cursor",
                wrapperClassName: "dermatologia-pregunta-texto",
                skipAddStyles: true,
                parseHTML: false,
                mergeTextNodes: true,
                useGraphemeSplitter: true,
            });
            preguntasRotativas.forEach(function (pregunta) {
                pregunta.split(/(\s+)/).forEach(function (segmento) {
                    typewriter.typeString(segmento);
                    if (/\S/.test(segmento)) {
                        typewriter.pauseFor(pausaEntrePalabrasMs);
                    }
                });
                typewriter.pauseFor(pausaEntrePreguntasMs).deleteAll(velocidadBorradoMs);
            });
            typewriter.start();
            let punteroSobreRotador = false;
            let focoEnRotador = false;

            function actualizarEstadoRotador() {
                if (document.hidden || punteroSobreRotador || focoEnRotador) {
                    typewriter.pause();
                } else {
                    typewriter.start();
                }
            }

            $rotadorPreguntas
                .on("mouseenter", function () {
                    punteroSobreRotador = true;
                    actualizarEstadoRotador();
                })
                .on("mouseleave", function () {
                    punteroSobreRotador = false;
                    actualizarEstadoRotador();
                })
                .on("focusin", function () {
                    focoEnRotador = true;
                    actualizarEstadoRotador();
                })
                .on("focusout", function (event) {
                    if (!event.relatedTarget || !this.contains(event.relatedTarget)) {
                        focoEnRotador = false;
                        actualizarEstadoRotador();
                    }
                });

            document.addEventListener("visibilitychange", actualizarEstadoRotador);
        }
    }

    /* ---- Flip cards de servicios ---- */
    function alternarTarjetaVolteable(tarjeta) {
        tarjeta.classList.toggle("volteada");
    }

    $(".tarjeta-volteable").on("click keydown", function (e) {
        if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return;
        if (e.type === "keydown") e.preventDefault();

        alternarTarjetaVolteable(this);
    });

    /* ---- Modal de certificados ---- */
    $("[data-certificado]").on("click", function () {
        const src = $(this).data("src");
        const alt = $(this).data("alt");
        const orientacion = $(this).hasClass("certificado-vertical")
            ? "certificado-vertical"
            : "certificado-horizontal";
        $("#imagen-modal-certificado")
            .attr("src", src)
            .attr("alt", alt)
            .removeClass("certificado-vertical certificado-horizontal")
            .addClass(orientacion);
        $("#modal-certificado").show();
    });
    $("#modal-certificado").on("click", function () {
        $(this).hide();
    });

    /* ---- Carrusel de Conócenos ---- */
    let indiceCarrusel = 0;
    const cantidadSlides = $(".carrusel-slide").length;

    function mostrarSlide(indice) {
        indiceCarrusel = (indice + cantidadSlides) % cantidadSlides;
        $(".carrusel-trayecto").css("transform", "translateX(-" + (indiceCarrusel * 100) + "%)");
        $(".carrusel-indicador")
            .removeClass("activo")
            .eq(indiceCarrusel)
            .addClass("activo");
    }

    $(".carrusel-anterior").on("click", function () {
        mostrarSlide(indiceCarrusel - 1);
    });
    $(".carrusel-siguiente").on("click", function () {
        mostrarSlide(indiceCarrusel + 1);
    });
    $(".carrusel-indicador").on("click", function () {
        mostrarSlide($(this).index());
    });

    const intervaloCarrusel = cantidadSlides > 1
        ? setInterval(function () {
            mostrarSlide(indiceCarrusel + 1);
        }, 3000)
        : null;

    /* ---- FAQ acordeón ---- */
    $(".faq-pregunta").on("click", function () {
        const $item = $(this).closest(".faq-item");
        const yaAbierto = $item.hasClass("abierto");
        $(".faq-item").removeClass("abierto");
        if (!yaAbierto) $item.addClass("abierto");
    });

    /* ---- Formulario: estado inicial ---- */
    cargarHistorial();
    refrescarBloqueo();
    const intervalo = setInterval(refrescarBloqueo, 1000);

    // Si el usuario cambia de pestaña / vuelve
    $(window).on("focus pageshow", refrescarBloqueo);
    window.addEventListener("storage", refrescarBloqueo);
    document.addEventListener("visibilitychange", refrescarBloqueo);

    /* ---- Formulario: listeners ---- */
    $("#formulario-contacto")
        .find("input, select, textarea")
        .on("input change", function () {
            const $campo = $(this);
            const nombre = $campo.attr("name");

            if (nombre === "consentimientoDatos") {
                consentimientoDatos = $campo.is(":checked");
            } else if (nombre === "telefono") {
                // Filtrar sólo dígitos
                const soloDigitos = $campo.val().replace(/[^0-9]/g, "");
                $campo.val(soloDigitos);
                formulario.telefono = soloDigitos;
            } else {
                formulario[nombre] = $campo.val();
            }

            if (nombre === "motivo") {
                if (formulario.motivo === "Otro") {
                    $("#grupo-otro-motivo").addClass("visible");
                } else {
                    $("#grupo-otro-motivo").removeClass("visible");
                    formulario.otroMotivo = "";
                    $("#otroMotivo").val("");
                }
            }

            refrescarFormulario();
        });

    $("#motivo").on("blur", function () {
        motivoTocado = true;
        refrescarFormulario();
    });

    $("#formulario-contacto").on("submit", function (e) {
        e.preventDefault();
        enviarFormulario();
    });

    /* ---- Modal de historial ---- */
    $("#boton-historial").on("click", function () {
        renderizarHistorial();
        $("#modal-historial").show();
    });
    $("#cerrar-historial").on("click", function () {
        $("#modal-historial").hide();
    });
    $("#modal-historial").on("click", function (e) {
        if (e.target === this) $(this).hide();
    });

    /* ---- Limpieza ---- */
    $(window).on("unload", function () {
        clearInterval(intervalo);
        clearInterval(intervaloCarrusel);
    });
});