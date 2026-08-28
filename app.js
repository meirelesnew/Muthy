// ============================================================
// MUTHY - DIVISOR DE VÍDEOS
// FFmpeg.wasm
// ============================================================

// ------------------------------------------------------------
// CONFIGURAÇÕES
// ------------------------------------------------------------

const CORE_VERSION = "0.12.10";

const CORE_BASE_URL =
  `https://cdn.jsdelivr.net/npm/@ffmpeg/core@${CORE_VERSION}/dist/umd`;


// ------------------------------------------------------------
// VARIÁVEIS
// ------------------------------------------------------------

let ffmpeg = null;

let isEngineReady = false;

let isLoadingEngine = false;

let currentFile = null;

let segmentTime = 30;

let generatedBlobs = [];


// ------------------------------------------------------------
// ELEMENTOS DO HTML
// ------------------------------------------------------------

const engineDot =
  document.getElementById("engineDot");

const engineStatus =
  document.getElementById("engineStatus");

const dropZone =
  document.getElementById("dropZone");

const videoInput =
  document.getElementById("videoInput");

const sizeWarning =
  document.getElementById("sizeWarning");

const previewCard =
  document.getElementById("previewCard");

const originalVideoPreview =
  document.getElementById("originalVideoPreview");

const videoName =
  document.getElementById("videoName");

const videoStats =
  document.getElementById("videoStats");

const estimatedParts =
  document.getElementById("estimatedParts");

const processBtn =
  document.getElementById("processBtn");

const timeBtns =
  document.querySelectorAll(".time-btn");

const statusContainer =
  document.getElementById("statusContainer");

const statusText =
  document.getElementById("statusText");

const statusPercent =
  document.getElementById("statusPercent");

const progressBar =
  document.getElementById("progressBar");

const logText =
  document.getElementById("logText");

const resultsContainer =
  document.getElementById("resultsContainer");

const partsList =
  document.getElementById("partsList");

const downloadZipBtn =
  document.getElementById("downloadZipBtn");


// ============================================================
// SERVICE WORKER
// ============================================================

if ("serviceWorker" in navigator) {

  window.addEventListener("load", () => {

    navigator.serviceWorker
      .register("./sw.js")
      .then(() => {
        console.log(
          "Service Worker registrado."
        );
      })
      .catch(error => {
        console.warn(
          "Service Worker não registrado:",
          error
        );
      });

  });

}


// ============================================================
// FUNÇÃO PARA ATUALIZAR STATUS
// ============================================================

function setEngineStatus(
  text,
  type = "loading"
) {

  engineStatus.innerText = text;

  if (type === "ready") {

    engineDot.className =
      "w-2 h-2 rounded-full bg-emerald-500";

  }

  else if (type === "error") {

    engineDot.className =
      "w-2 h-2 rounded-full bg-red-500";

  }

  else {

    engineDot.className =
      "w-2 h-2 rounded-full bg-amber-500 animate-pulse";

  }

}


// ============================================================
// CARREGAR FFmpeg
// ============================================================

async function loadFFmpeg() {

  if (isEngineReady) {
    return true;
  }

  if (isLoadingEngine) {
    return false;
  }

  isLoadingEngine = true;

  setEngineStatus(
    "Carregando motor de vídeo..."
  );

  processBtn.disabled = true;

  processBtn.innerText =
    "Carregando motor...";


  try {

    // Verificação das bibliotecas
    if (!window.FFmpegWASM) {

      throw new Error(
        "Biblioteca FFmpeg não encontrada."
      );

    }

    if (!window.FFmpegUtil) {

      throw new Error(
        "Biblioteca FFmpeg Util não encontrada."
      );

    }


    const { FFmpeg } = window.FFmpegWASM;

    const {
      toBlobURL
    } = window.FFmpegUtil;


    ffmpeg = new FFmpeg();


    // --------------------------------------------------------
    // LOG
    // --------------------------------------------------------

    ffmpeg.on(
      "log",
      ({ message }) => {

        console.log(
          "[FFmpeg]",
          message
        );

        if (
          message &&
          message.length < 100
        ) {

          logText.innerText =
            message;

        }

      }
    );


    // --------------------------------------------------------
    // PROGRESSO
    // --------------------------------------------------------

    ffmpeg.on(
      "progress",
      ({ progress }) => {

        const percent =
          Math.min(
            100,
            Math.max(
              0,
              Math.round(
                progress * 100
              )
            )
          );

        progressBar.style.width =
          percent + "%";

        statusPercent.innerText =
          percent + "%";

      }
    );


    // --------------------------------------------------------
    // CARREGAR CORE
    //
    // toBlobURL evita o problema de CORS/Worker
    // --------------------------------------------------------

    const coreURL =
      await toBlobURL(
        `${CORE_BASE_URL}/ffmpeg-core.js`,
        "text/javascript"
      );

    const wasmURL =
      await toBlobURL(
        `${CORE_BASE_URL}/ffmpeg-core.wasm`,
        "application/wasm"
      );


    console.log(
      "Carregando FFmpeg Core..."
    );


    await ffmpeg.load({

      coreURL,

      wasmURL

    });


    // --------------------------------------------------------
    // MOTOR PRONTO
    // --------------------------------------------------------

    isEngineReady = true;

    setEngineStatus(
      "Motor de vídeo pronto",
      "ready"
    );

    processBtn.disabled =
      !currentFile;

    processBtn.innerText =
      currentFile
        ? "Fatiar Vídeo"
        : "Selecione um vídeo";

    console.log(
      "FFmpeg carregado com sucesso."
    );

    return true;


  } catch (error) {

    console.error(
      "Erro ao carregar FFmpeg:",
      error
    );

    setEngineStatus(
      "Erro ao carregar motor",
      "error"
    );

    processBtn.disabled = true;

    processBtn.innerText =
      "Erro ao carregar motor";


    alert(
      "Não foi possível carregar o motor de vídeo.\n\n" +
      "Abra o Console (F12) para ver o erro."
    );

    return false;


  } finally {

    isLoadingEngine = false;

  }

}


// ============================================================
// SELEÇÃO DO ARQUIVO
// ============================================================

videoInput.addEventListener(
  "change",
  event => {

    if (
      event.target.files &&
      event.target.files.length
    ) {

      handleFileSelected(
        event.target.files[0]
      );

    }

  }
);


// ============================================================
// DRAG & DROP
// ============================================================

dropZone.addEventListener(
  "dragover",
  event => {

    event.preventDefault();

    dropZone.classList.add(
      "bg-emerald-100"
    );

  }
);


dropZone.addEventListener(
  "dragleave",
  () => {

    dropZone.classList.remove(
      "bg-emerald-100"
    );

  }
);


dropZone.addEventListener(
  "drop",
  event => {

    event.preventDefault();

    dropZone.classList.remove(
      "bg-emerald-100"
    );


    if (
      event.dataTransfer.files.length
    ) {

      handleFileSelected(
        event.dataTransfer.files[0]
      );

    }

  }
);


// ============================================================
// SELEÇÃO 15 / 30 / 60
// ============================================================

timeBtns.forEach(
  button => {

    button.addEventListener(
      "click",
      () => {

        timeBtns.forEach(
          btn => {

            btn.className =
              "time-btn py-2 border rounded-lg " +
              "font-medium text-sm border-gray-300 " +
              "bg-white text-gray-700 " +
              "hover:bg-gray-100";

          }
        );


        button.className =
          "time-btn py-2 border rounded-lg " +
          "font-medium text-sm border-emerald-500 " +
          "bg-emerald-50 text-emerald-700 font-bold";


        segmentTime =
          Number(
            button.dataset.time
          );


        updateEstimates();

      }
    );

  }
);


// ============================================================
// RECEBER VÍDEO
// ============================================================

function handleFileSelected(file) {

  if (
    !file.type.startsWith("video/")
  ) {

    alert(
      "Por favor, selecione um arquivo de vídeo válido."
    );

    return;

  }


  currentFile = file;


  // Limpar resultados anteriores
  partsList.innerHTML = "";

  generatedBlobs = [];

  resultsContainer.classList.add(
    "hidden"
  );


  videoName.innerText =
    file.name;


  // Aviso para vídeos grandes
  if (
    file.size >
    100 * 1024 * 1024
  ) {

    sizeWarning.classList.remove(
      "hidden"
    );

  }

  else {

    sizeWarning.classList.add(
      "hidden"
    );

  }


  // Criar preview
  const videoURL =
    URL.createObjectURL(file);

  originalVideoPreview.src =
    videoURL;


  originalVideoPreview.onloadedmetadata =
    async () => {

      updateEstimates();

      previewCard.classList.remove(
        "hidden"
      );


      if (!isEngineReady) {

        processBtn.disabled = false;

        processBtn.innerText =
          "Carregar motor";

      }

      else {

        processBtn.disabled = false;

        processBtn.innerText =
          "Fatiar Vídeo";

      }

    };

}


// ============================================================
// ESTIMATIVA
// ============================================================

function updateEstimates() {

  if (
    !currentFile ||
    !originalVideoPreview.duration
  ) {

    return;

  }


  const duration =
    originalVideoPreview.duration;


  const parts =
    Math.ceil(
      duration / segmentTime
    );


  const sizeMB =
    (
      currentFile.size /
      (1024 * 1024)
    ).toFixed(1);


  const mins =
    Math.floor(
      duration / 60
    );


  const secs =
    Math.floor(
      duration % 60
    );


  const durationFormatted =
    `${mins > 0 ? mins + "m " : ""}${secs}s`;


  videoStats.innerText =
    `Tamanho: ${sizeMB} MB | Duração: ${durationFormatted}`;


  estimatedParts.innerText =
    `Serão geradas aproximadamente ${parts} parte(s) de ${segmentTime}s.`;

}


// ============================================================
// BOTÃO PRINCIPAL
// ============================================================

processBtn.addEventListener(
  "click",
  async () => {

    if (!currentFile) {

      return;

    }


    // Primeiro clique carrega o FFmpeg
    if (!isEngineReady) {

      const loaded =
        await loadFFmpeg();

      if (!loaded) {
        return;
      }

      processBtn.innerText =
        "Fatiar Vídeo";

      return;

    }


    await processVideo();

  }
);


// ============================================================
// LIMPAR MEMÓRIA DO FFmpeg
// ============================================================

async function clearVirtualFS() {

  if (!ffmpeg) {
    return;
  }


  try {

    const files =
      await ffmpeg.listDir("/");


    for (
      const file of files
    ) {

      if (
        file.name.startsWith("input") ||
        file.name.startsWith("parte_")
      ) {

        try {

          await ffmpeg.deleteFile(
            file.name
          );

        } catch (_) {}

      }

    }

  }

  catch (error) {

    console.log(
      "Limpeza do FS:",
      error
    );

  }

}


// ============================================================
// PROCESSAR VÍDEO
// ============================================================

async function processVideo() {

  if (
    !currentFile ||
    !ffmpeg ||
    !isEngineReady
  ) {

    return;

  }


  processBtn.disabled =
    true;


  partsList.innerHTML =
    "";


  generatedBlobs =
    [];


  resultsContainer.classList.add(
    "hidden"
  );


  statusContainer.classList.remove(
    "hidden"
  );


  progressBar.style.width =
    "0%";


  statusPercent.innerText =
    "0%";


  statusText.innerText =
    "Preparando vídeo...";


  try {

    await clearVirtualFS();


    // --------------------------------------------------------
    // Nome da entrada
    // --------------------------------------------------------

    const extension =
      getExtension(
        currentFile.name
      );


    const inputName =
      `input.${extension}`;


    // --------------------------------------------------------
    // Escrever arquivo
    // --------------------------------------------------------

    statusText.innerText =
      "Lendo arquivo de vídeo...";


    const data =
      await window.FFmpegUtil.fetchFile(
        currentFile
      );


    await ffmpeg.writeFile(
      inputName,
      data
    );


    // --------------------------------------------------------
    // CORTE
    //
    // Mantemos -c copy nesta primeira versão.
    // Isso é muito mais rápido e não reduz a qualidade.
    // --------------------------------------------------------

    statusText.innerText =
      `Dividindo em partes de ${segmentTime}s...`;


    await ffmpeg.exec([

      "-i",
      inputName,

      "-map",
      "0",

      "-c",
      "copy",

      "-f",
      "segment",

      "-segment_time",
      String(segmentTime),

      "-reset_timestamps",
      "1",

      "parte_%03d.mp4"

    ]);


    // --------------------------------------------------------
    // Encontrar partes
    // --------------------------------------------------------

    statusText.innerText =
      "Preparando arquivos...";


    const files =
      await ffmpeg.listDir("/");


    const partFiles =
      files
        .map(
          file => file.name
        )
        .filter(
          name =>
            name.startsWith(
              "parte_"
            ) &&
            name.endsWith(
              ".mp4"
            )
        )
        .sort();


    if (!partFiles.length) {

      throw new Error(
        "O FFmpeg não gerou nenhuma parte."
      );

    }


    // --------------------------------------------------------
    // Mostrar resultados
    // --------------------------------------------------------

    resultsContainer.classList.remove(
      "hidden"
    );


    for (
      let i = 0;
      i < partFiles.length;
      i++
    ) {

      const filename =
        partFiles[i];


      const data =
        await ffmpeg.readFile(
          filename
        );


      const blob =
        new Blob(
          [data.buffer],
          {
            type:
              "video/mp4"
          }
        );


      const videoURL =
        URL.createObjectURL(
          blob
        );


      const number =
        String(i + 1)
          .padStart(2, "0");


      const outputName =
        `status_parte_${number}.mp4`;


      generatedBlobs.push({

        name:
          outputName,

        blob:
          blob

      });


      createPartCard({

        index:
          i + 1,

        blob,

        videoURL,

        filename:
          outputName

      });

    }


    progressBar.style.width =
      "100%";

    statusPercent.innerText =
      "100%";


    statusText.innerText =
      "Vídeo dividido com sucesso!";


    logText.innerText =
      `${partFiles.length} parte(s) gerada(s).`;


  }

  catch (error) {

    console.error(
      "Erro durante processamento:",
      error
    );


    statusText.innerText =
      "Erro ao processar o vídeo";


    logText.innerText =
      error.message ||
      "Erro desconhecido";


    alert(
      "Não foi possível dividir o vídeo.\n\n" +
      (error.message || "")
    );

  }

  finally {

    processBtn.disabled =
      false;

    processBtn.innerText =
      "Fatiar Vídeo";

  }

}


// ============================================================
// CRIAR CARD DA PARTE
// ============================================================

function createPartCard({
  index,
  blob,
  videoURL,
  filename
}) {

  const card =
    document.createElement(
      "div"
    );


  card.className =
    "flex flex-col sm:flex-row " +
    "items-center justify-between " +
    "bg-gray-50 p-4 rounded-xl " +
    "border border-gray-200 gap-4";


  const info =
    document.createElement(
      "div"
    );


  info.className =
    "w-full sm:w-auto";


  info.innerHTML =
    `
      <div class="font-semibold text-gray-800">
        Parte ${index}
      </div>

      <div class="text-xs text-gray-500">
        ${filename}
      </div>
    `;


  const video =
    document.createElement(
      "video"
    );


  video.src =
    videoURL;

  video.controls =
    true;

  video.className =
    "w-full sm:w-44 h-28 " +
    "object-cover rounded-lg bg-black";


  const actions =
    document.createElement(
      "div"
    );


  actions.className =
    "flex gap-2";


  // Download
  const download =
    document.createElement(
      "a"
    );


  download.href =
    videoURL;

  download.download =
    filename;

  download.className =
    "px-3 py-2 bg-gray-200 " +
    "text-gray-700 text-sm " +
    "rounded-lg font-medium";


  download.innerText =
    "Baixar";


  // Compartilhar
  const share =
    document.createElement(
      "button"
    );


  share.className =
    "px-3 py-2 bg-emerald-600 " +
    "text-white text-sm " +
    "rounded-lg font-medium";


  share.innerText =
    "Compartilhar";


  share.addEventListener(
    "click",
    () =>
      shareVideo(
        blob,
        filename
      )
  );


  actions.appendChild(
    download
  );

  actions.appendChild(
    share
  );


  card.appendChild(
    info
  );

  card.appendChild(
    video
  );

  card.appendChild(
    actions
  );


  partsList.appendChild(
    card
  );

}


// ============================================================
// COMPARTILHAR
// ============================================================

async function shareVideo(
  blob,
  filename
) {

  try {

    const file =
      new File(
        [blob],
        filename,
        {
          type:
            "video/mp4"
        }
      );


    if (
      navigator.canShare &&
      navigator.canShare({
        files: [file]
      })
    ) {

      await navigator.share({

        files: [file],

        title:
          "Vídeo para WhatsApp"

      });

    }

    else {

      alert(
        "O compartilhamento direto " +
        "não é suportado neste navegador.\n\n" +
        "Use o botão Baixar."
      );

    }

  }

  catch (error) {

    if (
      error.name !==
      "AbortError"
    ) {

      console.error(
        "Erro ao compartilhar:",
        error
      );

    }

  }

}


// ============================================================
// DOWNLOAD ZIP
// ============================================================

downloadZipBtn.addEventListener(
  "click",
  async () => {

    if (
      !generatedBlobs.length
    ) {

      return;

    }


    if (
      typeof JSZip ===
      "undefined"
    ) {

      alert(
        "Biblioteca ZIP não carregada."
      );

      return;

    }


    const zip =
      new JSZip();


    generatedBlobs.forEach(
      item => {

        zip.file(
          item.name,
          item.blob
        );

      }
    );


    statusText.innerText =
      "Criando arquivo ZIP...";


    const content =
      await zip.generateAsync(
        {
          type:
            "blob"
        }
      );


    const url =
      URL.createObjectURL(
        content
      );


    const link =
      document.createElement(
        "a"
      );


    link.href =
      url;

    link.download =
      "videos_whatsapp.zip";


    document.body.appendChild(
      link
    );


    link.click();


    link.remove();


    URL.revokeObjectURL(
      url
    );


    statusText.innerText =
      "ZIP criado com sucesso!";

  }
);


// ============================================================
// EXTENSÃO DO ARQUIVO
// ============================================================

function getExtension(
  filename
) {

  const parts =
    filename.split(".");


  if (
    parts.length < 2
  ) {

    return "mp4";

  }


  return parts
    .pop()
    .toLowerCase()
    .replace(
      /[^a-z0-9]/g,
      ""
    );

}
