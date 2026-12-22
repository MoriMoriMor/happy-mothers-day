(() => {
  "use strict";

  const screens = {
    intro: document.getElementById("screenIntro"),
    camera: document.getElementById("screenCamera"),
    result: document.getElementById("screenResult"),
  };

  const btnStart = document.getElementById("btnStart");
  const btnBackFromCamera = document.getElementById("btnBackFromCamera");
  const btnSwitchCamera = document.getElementById("btnSwitchCamera");
  const btnRetryCamera = document.getElementById("btnRetryCamera");
  const btnShutter = document.getElementById("btnShutter");
  const btnTimerToggle = document.getElementById("btnTimerToggle");
  const btnCancelCountdown = document.getElementById("btnCancelCountdown");
  const btnRetake = document.getElementById("btnRetake");
  const btnReadAgain = document.getElementById("btnReadAgain");

  const cameraVideo = document.getElementById("cameraVideo");
  const cameraLoading = document.getElementById("cameraLoading");
  const cameraError = document.getElementById("cameraError");
  const errorTitle = document.getElementById("errorTitle");
  const errorDesc = document.getElementById("errorDesc");
  const cameraHint = document.getElementById("cameraHint");

  const countdownOverlay = document.getElementById("countdownOverlay");
  const countdownNumber = document.getElementById("countdownNumber");
  const flashOverlay = document.getElementById("flashOverlay");
  const photoCanvas = document.getElementById("photoCanvas");
  const ctx = photoCanvas.getContext("2d");

  let activeScreen = "intro";
  let mediaStream = null;
  let facingMode = "user"; // Kamera depan secara default
  let useTimer = true;
  let countdownId = null;
  let countdownRemaining = 0;

  function showScreen(target) {
    if (activeScreen === target) return;

    const prevEl = screens[activeScreen];
    const nextEl = screens[target];

    prevEl.classList.remove("is-visible");
    prevEl.setAttribute("aria-hidden", "true");

    // Sembunyikan layar lama segera agar transisi rapi di mobile
    prevEl.classList.remove("is-active");

    nextEl.classList.add("is-active");
    nextEl.setAttribute("aria-hidden", "false");
    activeScreen = target;

    // Force reflow agar transition berjalan mulus
    void nextEl.offsetWidth;
    nextEl.classList.add("is-visible");
    window.scrollTo(0, 0);
  }

  function clearCanvas() {
    if (!ctx) return;
    ctx.clearRect(0, 0, photoCanvas.width, photoCanvas.height);
  }

  function stopCamera() {
    cancelCountdown();
    if (mediaStream) {
      mediaStream.getTracks().forEach((track) => track.stop());
      mediaStream = null;
    }
    cameraVideo.srcObject = null;
    btnShutter.disabled = true;
  }

  function showCameraError(title, description) {
    cameraLoading.hidden = true;
    cameraError.hidden = false;
    errorTitle.textContent = title;
    errorDesc.textContent = description;
    btnShutter.disabled = true;
  }

  async function startCamera() {
    stopCamera();
    cameraError.hidden = true;
    cameraLoading.hidden = false;
    cameraHint.textContent = "Arahkan wajah ke tengah";

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const needsHttps =
        window.location.protocol !== "https:" &&
        window.location.hostname !== "localhost" &&
        window.location.hostname !== "127.0.0.1";

      showCameraError(
        "Kamera tidak tersedia",
        needsHttps
          ? "Halaman ini perlu dibuka melalui tautan HTTPS agar browser mengizinkan kamera."
          : "Browser ini belum mendukung akses kamera secara langsung."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1080 },
          height: { ideal: 1350 },
        },
        audio: false,
      });

      // Jika pengguna sudah pindah layar saat izin baru diberikan
      if (activeScreen !== "camera") {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      mediaStream = stream;
      cameraVideo.srcObject = stream;
      cameraVideo.classList.toggle("is-rear", facingMode === "environment");

      try {
        await cameraVideo.play();
      } catch {
        // Safari kadang sudah memulai video otomatis lewat atribut autoplay
      }

      cameraLoading.hidden = true;
      btnShutter.disabled = false;
    } catch (err) {
      const name = err && err.name ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        showCameraError(
          "Izin kamera ditolak",
          "Izinkan akses kamera di pengaturan browser lalu ketuk Coba Lagi."
        );
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        showCameraError(
          "Kamera tidak ditemukan",
          "Perangkat ini tidak memiliki kamera yang siap dipakai."
        );
      } else if (name === "NotReadableError" || name === "TrackStartError") {
        showCameraError(
          "Kamera sedang dipakai",
          "Tutup aplikasi lain yang sedang menggunakan kamera, lalu coba lagi."
        );
      } else {
        showCameraError(
          "Kamera belum terbuka",
          "Terjadi kendala saat membuka kamera. Silakan coba lagi."
        );
      }
    }
  }

  function cancelCountdown() {
    if (countdownId !== null) {
      window.clearInterval(countdownId);
      countdownId = null;
    }
    countdownRemaining = 0;
    countdownOverlay.hidden = true;
    btnCancelCountdown.hidden = true;
    btnShutter.disabled = !mediaStream;
    btnSwitchCamera.disabled = false;
    cameraHint.textContent = "Arahkan wajah ke tengah";
  }

  function triggerCountdownTick(value) {
    countdownNumber.textContent = String(value);
    countdownNumber.classList.remove("is-popping");
    void countdownNumber.offsetWidth;
    countdownNumber.classList.add("is-popping");
  }

  function startCaptureSequence() {
    if (!mediaStream || countdownId !== null) return;

    if (!useTimer) {
      capturePhoto();
      return;
    }

    countdownRemaining = 3;
    btnShutter.disabled = true;
    btnSwitchCamera.disabled = true;
    btnCancelCountdown.hidden = false;
    countdownOverlay.hidden = false;
    cameraHint.textContent = "Siap-siap senyum...";
    triggerCountdownTick(countdownRemaining);

    countdownId = window.setInterval(() => {
      countdownRemaining -= 1;
      if (countdownRemaining <= 0) {
        cancelCountdown();
        capturePhoto();
        return;
      }
      triggerCountdownTick(countdownRemaining);
    }, 760);
  }

  function triggerFlash() {
    flashOverlay.classList.add("is-flashing");
    window.setTimeout(() => {
      flashOverlay.classList.remove("is-flashing");
    }, 90);
  }

  function capturePhoto() {
    const videoW = cameraVideo.videoWidth;
    const videoH = cameraVideo.videoHeight;
    if (!videoW || !videoH || !ctx) {
      startCamera();
      return;
    }

    const outW = photoCanvas.width; // 800
    const outH = photoCanvas.height; // 1000 (rasio 4:5)
    const targetRatio = outW / outH;
    const sourceRatio = videoW / videoH;

    // Hitung crop tengah agar hasil sama persis dengan pratinjau object-fit: cover
    let sx = 0;
    let sy = 0;
    let sw = videoW;
    let sh = videoH;

    if (sourceRatio > targetRatio) {
      sw = videoH * targetRatio;
      sx = (videoW - sw) / 2;
    } else if (sourceRatio < targetRatio) {
      sh = videoW / targetRatio;
      sy = (videoH - sh) / 2;
    }

    triggerFlash();

    ctx.save();
    clearCanvas();

    // Sentuhan warna potret hangat dan lembut (tanpa berlebihan)
    if ("filter" in ctx) {
      ctx.filter = "contrast(1.04) saturate(1.06) brightness(1.02) sepia(0.06)";
    }

    // Mirror khusus kamera depan agar hasil sesuai dengan cermin pratinjau
    if (facingMode === "user") {
      ctx.translate(outW, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(cameraVideo, sx, sy, sw, sh, 0, 0, outW, outH);
    ctx.restore();

    // Vinyet tipis agar terasa seperti foto potret berbingkai
    ctx.save();
    const vignette = ctx.createRadialGradient(
      outW / 2,
      outH / 2,
      outW * 0.34,
      outW / 2,
      outH / 2,
      outH * 0.68
    );
    vignette.addColorStop(0, "rgba(36, 24, 15, 0)");
    vignette.addColorStop(1, "rgba(36, 24, 15, 0.16)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, outW, outH);
    ctx.restore();

    // Matikan kamera segera setelah foto diambil (privasi & hemat baterai)
    stopCamera();
    showScreen("result");
  }

  // Event listeners
  btnStart.addEventListener("click", () => {
    clearCanvas();
    showScreen("camera");
    startCamera();
  });

  btnBackFromCamera.addEventListener("click", () => {
    stopCamera();
    showScreen("intro");
  });

  btnSwitchCamera.addEventListener("click", () => {
    facingMode = facingMode === "user" ? "environment" : "user";
    startCamera();
  });

  btnRetryCamera.addEventListener("click", () => {
    startCamera();
  });

  btnTimerToggle.addEventListener("click", () => {
    useTimer = !useTimer;
    btnTimerToggle.classList.toggle("is-on", useTimer);
    btnTimerToggle.setAttribute("aria-pressed", String(useTimer));
  });

  btnShutter.addEventListener("click", () => {
    startCaptureSequence();
  });

  btnCancelCountdown.addEventListener("click", () => {
    cancelCountdown();
  });

  btnRetake.addEventListener("click", () => {
    clearCanvas();
    showScreen("camera");
    startCamera();
  });

  btnReadAgain.addEventListener("click", () => {
    stopCamera();
    clearCanvas();
    showScreen("intro");
  });

  // Pastikan stream kamera selalu dilepas saat tab ditutup atau disembunyikan
  window.addEventListener("pagehide", () => {
    stopCamera();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && activeScreen === "camera") {
      stopCamera();
      showCameraError(
        "Kamera dijeda",
        "Ketuk Coba Lagi untuk membuka kamera kembali."
      );
    }
  });

  // Aktifkan layar pembuka dengan fade-in halus
  window.requestAnimationFrame(() => {
    screens.intro.classList.add("is-visible");
  });
})();
