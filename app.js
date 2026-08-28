// 1. Polyfill para liberar Web Workers Cross-Origin no GitHub Pages
const NativeWorker = window.Worker;
window.Worker = class extends NativeWorker {
  constructor(scriptURL, options) {
    if (typeof scriptURL === 'string' && (scriptURL.startsWith('http://') || scriptURL.startsWith('https://'))) {
      const blob = new Blob([`importScripts("${scriptURL}");`], { type: 'text/javascript' });
      super(URL.createObjectURL(blob), options);
    } else {
      super(scriptURL, options);
    }
  }
};

// 2. Registra o Service Worker do PWA
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .then(() => console.log('PWA Service Worker registrado com sucesso!'))
      .catch((err) => console.log('Falha ao registrar Service Worker:', err));
  });
}

// Substituição: usar a API oficial do pacote @ffmpeg/ffmpeg (createFFmpeg / fetchFile / FS / run)
// Observação: index.html carrega o UMD que expõe o objeto global `FFmpeg` com createFFmpeg e fetchFile.
const { createFFmpeg, fetchFile } = FFmpeg;

let ffmpeg = null;
let isEngineReady = false;
let currentFile = null;
let segmentTime = 30;
let generatedBlobs = [];

// Elementos do DOM
const engineDot = document.getElementById('engineDot');
const engineStatus = document.getElementById('engineStatus');
const dropZone = document.getElementById('dropZone');
const videoInput = document.getElementById('videoInput');
const sizeWarning = document.getElementById('sizeWarning');
const previewCard = document.getElementById('previewCard');
const originalVideoPreview = document.getElementById('originalVideoPreview');
const videoName = document.getElementById('videoName');
const videoStats = document.getElementById('videoStats');
const estimatedParts = document.getElementById('estimatedParts');
const processBtn = document.getElementById('processBtn');
const timeBtns = document.querySelectorAll('.time-btn');

const statusContainer = document.getElementById('statusContainer');
const statusText = document.getElementById('statusText');
const statusPercent = document.getElementById('statusPercent');
const progressBar = document.getElementById('progressBar');
const logText = document.getElementById('logText');
const resultsContainer = document.getElementById('resultsContainer');
const partsList = document.getElementById('partsList');
const downloadZipBtn = document.getElementById('downloadZipBtn');

// Limpeza da memória virtual do FFmpeg
async function clearVirtualFS() {
  try {
    const dirFiles = ffmpeg.FS('readdir', '/');
    for (const name of dirFiles) {
      if (name.startsWith('input.') || name.startsWith('parte_')) {
        try { ffmpeg.FS('unlink', name); } catch (e) { /* ignore */ }
      }
    }
  } catch (err) {
    console.log('Nenhum arquivo anterior para limpar');
  }
}

// Pré-carregamento do FFmpeg
async function preloadFFmpeg() {
  try {
    // corePath compatível com a versão do pacote @ffmpeg/ffmpeg incluido no index.html
    const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd';

    ffmpeg = createFFmpeg({
      log: true,
      corePath: `${baseURL}/ffmpeg-core.js`
    });

    ffmpeg.setProgress(({ ratio }) => {
      const pct = Math.min(100, Math.max(0, Math.round(ratio * 100)));
      if (progressBar) progressBar.style.width = pct + '%';
      if (statusPercent) statusPercent.innerText = pct + '%';
    });

    ffmpeg.setLogger(({ message }) => {
      if (message && message.length < 200 && logText) logText.innerText = message;
    });

    await ffmpeg.load();

    isEngineReady = true;
    if (engineDot) engineDot.className = 'w-2 h-2 rounded-full bg-emerald-500';
    if (engineStatus) engineStatus.innerText = 'Motor de vídeo pronto';

    if (currentFile && processBtn) {
      processBtn.disabled = false;
      processBtn.innerText = 'Fatiar Vídeo';
    }
  } catch (err) {
    console.error(err);
    if (engineDot) engineDot.className = 'w-2 h-2 rounded-full bg-red-500';
    if (engineStatus) engineStatus.innerText = 'Erro ao carregar motor. Recarregue a página.';
  }
}

window.addEventListener('DOMContentLoaded', preloadFFmpeg);

// Suporte a Drag & Drop
if (dropZone) {
  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('bg-emerald-100');
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('bg-emerald-100');
  });

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('bg-emerald-100');
    if (e.dataTransfer.files.length) handleFileSelected(e.dataTransfer.files[0]);
  });
}

if (videoInput) {
  videoInput.addEventListener('change', (e) => {
    if (e.target.files.length) handleFileSelected(e.target.files[0]);
  });
}

// Seletor de tempo
timeBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    timeBtns.forEach(b => {
      b.className = 'time-btn py-2 border rounded-lg font-medium text-sm border-gray-300 bg-white text-gray-700 hover:bg-gray-100';
    });
    btn.className = 'time-btn py-2 border rounded-lg font-medium text-sm border-emerald-500 bg-emerald-50 text-emerald-700 font-bold';
    segmentTime = parseInt(btn.dataset.time);
    updateEstimates();
  });
});

function handleFileSelected(file) {
  if (!file.type.startsWith('video/')) {
    alert('Por favor, selecione um arquivo de vídeo válido.');
    return;
  }

  currentFile = file;
  if (videoName) videoName.innerText = file.name;

  if (file.size > 100 * 1024 * 1024) {
    if (sizeWarning) sizeWarning.classList.remove('hidden');
  } else {
    if (sizeWarning) sizeWarning.classList.add('hidden');
  }

  const videoUrl = URL.createObjectURL(file);
  if (originalVideoPreview) originalVideoPreview.src = videoUrl;

  originalVideoPreview.onloadedmetadata = () => {
    updateEstimates();
    if (previewCard) previewCard.classList.remove('hidden');
    if (resultsContainer) resultsContainer.classList.add('hidden');

    if (isEngineReady && processBtn) {
      processBtn.disabled = false;
      processBtn.innerText = 'Fatiar Vídeo';
    } else if (processBtn) {
      processBtn.disabled = true;
      processBtn.innerText = 'Carregando motor...';
    }
  };
}

function updateEstimates() {
  if (!currentFile || !originalVideoPreview.duration) return;

  const duration = originalVideoPreview.duration;
  const parts = Math.ceil(duration / segmentTime);
  const sizeMB = (currentFile.size / (1024 * 1024)).toFixed(1);

  const mins = Math.floor(duration / 60);
  const secs = Math.floor(duration % 60);
  const durationFormatted = `${mins > 0 ? mins + 'm ' : ''}${secs}s`;

  if (videoStats) videoStats.innerText = `Tamanho: ${sizeMB} MB | Duração: ${durationFormatted}`;
  if (estimatedParts) estimatedParts.innerText = `Serão geradas aproximadamente ${parts} parte(s) de ${segmentTime}s.`;
}

// Processamento do vídeo
if (processBtn) {
  processBtn.addEventListener('click', async () => {
    if (!currentFile || !isEngineReady) return;

    if (partsList) partsList.innerHTML = '';
    generatedBlobs = [];
    if (resultsContainer) resultsContainer.classList.add('hidden');
    if (statusContainer) statusContainer.classList.remove('hidden');
    if (progressBar) progressBar.style.width = '10%';
    if (statusPercent) statusPercent.innerText = '10%';
    if (statusText) statusText.innerText = 'Lendo arquivo de vídeo...';

    try {
      await clearVirtualFS();

      const ext = currentFile.name.split('.').pop().toLowerCase() || 'mp4';
      const inputName = `input.${ext}`;

      // write file into ffmpeg FS
      ffmpeg.FS('writeFile', inputName, await fetchFile(currentFile));

      if (statusText) statusText.innerText = `Fatiando vídeo em partes de ${segmentTime}s...`;

      await ffmpeg.run(
        '-i', inputName,
        '-c', 'copy',
        '-map', '0',
        '-segment_time', String(segmentTime),
        '-f', 'segment',
        '-reset_timestamps', '1',
        'parte_%03d.mp4'
      );

      if (statusText) statusText.innerText = 'Gerando pré-visualizações...';

      const dirFiles = ffmpeg.FS('readdir', '/');
      const partFiles = dirFiles
        .filter(name => name.startsWith('parte_') && name.endsWith('.mp4'))
        .sort();

      if (resultsContainer) resultsContainer.classList.remove('hidden');

      for (let i = 0; i < partFiles.length; i++) {
        const filename = partFiles[i];
        const data = ffmpeg.FS('readFile', filename);
        const blob = new Blob([data.buffer], { type: 'video/mp4' });
        const videoUrl = URL.createObjectURL(blob);

        generatedBlobs.push({
          name: `status_parte_${String(i + 1).padStart(2, '0')}.mp4`,
          blob: blob
        });

        const card = document.createElement('div');
        card.className = 'flex flex-col sm:flex-row items-center justify-between bg-gray-50 p-4 rounded-xl border border-gray-200 gap-4';

        const infoDiv = document.createElement('div');
        infoDiv.innerHTML = `<div class="font-semibold text-gray-800">Parte ${i + 1} (${segmentTime}s)</div>`;

        const videoPreview = document.createElement('video');
        videoPreview.src = videoUrl;
        videoPreview.controls = true;
        videoPreview.className = 'w-full sm:w-44 h-28 object-cover rounded-lg bg-black';

        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'flex gap-2';

        const downloadBtn = document.createElement('a');
        downloadBtn.href = videoUrl;
        downloadBtn.download = `status_parte_${String(i + 1).padStart(2, '0')}.mp4`;
        downloadBtn.className = 'px-3 py-2 bg-gray-200 text-gray-700 text-sm rounded-lg font-medium';
        downloadBtn.innerText = 'Baixar';

        const shareBtn = document.createElement('button');
        shareBtn.className = 'px-3 py-2 bg-emerald-600 text-white text-sm rounded-lg font-medium';
        shareBtn.innerText = 'Compartilhar';
        shareBtn.onclick = async () => {
          const shareFile = new File([blob], `status_parte_${i + 1}.mp4`, { type: 'video/mp4' });
          if (navigator.canShare && navigator.canShare({ files: [shareFile] })) {
            await navigator.share({ files: [shareFile] });
          } else {
            alert('Compartilhamento direto não suportado. Use o botão Baixar.');
          }
        };

        actionsDiv.appendChild(downloadBtn);
        actionsDiv.appendChild(shareBtn);
        card.appendChild(infoDiv);
        card.appendChild(videoPreview);
        card.appendChild(actionsDiv);
        if (partsList) partsList.appendChild(card);
      }

      if (statusContainer) statusContainer.classList.add('hidden');

    } catch (err) {
      console.error(err);
      if (statusText) statusText.innerText = 'Erro ao processar o vídeo.';
      if (logText) logText.innerText = 'Tente um arquivo menor ou recarregue a página.';
    }
  });
}

// Download em ZIP
if (downloadZipBtn) {
  downloadZipBtn.addEventListener('click', async () => {
    if (!generatedBlobs.length) return;

    const zip = new JSZip();
    generatedBlobs.forEach(item => {
      zip.file(item.name, item.blob);
    });

    downloadZipBtn.innerText = 'Compactando...';
    downloadZipBtn.disabled = true;

    const zipContent = await zip.generateAsync({ type: 'blob' });
    const zipUrl = URL.createObjectURL(zipContent);

    const a = document.createElement('a');
    a.href = zipUrl;
    a.download = 'whatsapp_status_partes.zip';
    a.click();

    downloadZipBtn.innerText = '📦 Baixar Tudo (.ZIP)';
    downloadZipBtn.disabled = false;
  });
}
