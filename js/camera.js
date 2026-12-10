// Take a photo with the camera and put it on the page: Insert > Camera, "/camera" in a text box, or right-click > Camera.
// A window shows the live camera; the shutter (or Space) takes the photo, then Use photo puts it on the page.
// Several cameras (front and back on a Surface) can be switched; the choice is remembered.
(() => {
  const A = window.App, $ = s => document.querySelector(s);
  let dlg = null, stream = null;

  function stop() { if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } }
  function close() {
    stop(); if (!dlg) return; const d = dlg; dlg = null; removeEventListener('keydown', key, true);
    d.classList.add('out-dlg'); setTimeout(() => d.remove(), 170);
  }
  function key(e) {
    if (!dlg) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const b = dlg.querySelector(dlg.classList.contains('shot') ? '[data-k=use]' : '[data-k=snap]'); b && !b.disabled && b.click(); }
  }

  // at: where on the screen (inside the page) the photo goes; without it, near the text cursor or the middle of the view
  A.openCamera = at => {
    if (dlg) return;
    if (!at) {
      const s = getSelection(), vp = $('#viewport'), R = vp.getBoundingClientRect();
      let r = null; try { if (s.rangeCount && s.anchorNode && vp.contains(s.anchorNode)) r = s.getRangeAt(0).getBoundingClientRect(); } catch (e) { }
      at = r && (r.width || r.height) ? { x: r.left - R.left, y: r.bottom - R.top + 12 } : { x: R.width / 2 - 200, y: R.height / 2 - 150 };
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return A.toast('This device has no camera InkNote can use.');
    dlg = document.createElement('div'); dlg.className = 'dlg camdlg';
    dlg.innerHTML = '<div class="dcard camcard"><div class="camhead"><b>Camera</b><select class="camsel" title="Which camera" hidden></select><button class="camx" title="Close (Esc)">×</button></div>'
      + '<div class="camview"><video autoplay playsinline muted></video><canvas hidden></canvas><div class="camflash"></div><div class="cammsg">Starting the camera…</div></div>'
      + '<div class="cambar"><button class="tbtn" data-k="mirror" title="Flip the preview left to right (the photo is always the right way round)">Mirror</button><span class="camsp"></span>'
      + '<button class="camsnap" data-k="snap" title="Take the photo (Space)" disabled><i></i></button><span class="camsp"></span>'
      + '<button class="tbtn" data-k="retake">Retake</button><button class="tbtn pri" data-k="use" title="Put it on the page (Enter)">Use photo</button></div></div>';
    document.body.append(dlg); addEventListener('keydown', key, true);
    const video = dlg.querySelector('video'), canvas = dlg.querySelector('canvas'), msg = dlg.querySelector('.cammsg'), sel = dlg.querySelector('.camsel'), snapB = dlg.querySelector('[data-k=snap]');
    const st = A.tree.settings.camera = A.tree.settings.camera || {};
    dlg.classList.toggle('mirror', st.mirror !== false);
    dlg.addEventListener('pointerdown', e => { if (e.target === dlg) close(); });
    dlg.querySelector('.camx').onclick = close;

    async function start(id) {
      stop(); snapB.disabled = true; msg.hidden = false; msg.textContent = 'Starting the camera…';
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: id ? { deviceId: { exact: id }, width: { ideal: 1920 }, height: { ideal: 1080 } } : { width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (!dlg) return stop();
        video.srcObject = stream; await video.play().catch(() => { });
        msg.hidden = true; snapB.disabled = false;
        const cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'), cur = stream.getVideoTracks()[0].getSettings().deviceId;
        sel.innerHTML = ''; cams.forEach((c, i) => { const o = document.createElement('option'); o.value = c.deviceId; o.textContent = c.label || 'Camera ' + (i + 1); sel.append(o); });
        sel.value = cur || ''; sel.hidden = cams.length < 2; st.device = cur; A.dirty();
      } catch (e) {
        msg.hidden = false;
        msg.textContent = /NotAllowed|Permission/i.test(e.name + e.message) ? 'InkNote is not allowed to use the camera. Turn it on in Windows Settings > Privacy & security > Camera, then try again.'
          : /NotFound|Overconstrained/i.test(e.name) ? (id ? (delete st.device, start()) && 'Trying another camera…' : 'No camera was found.') : 'The camera could not start: ' + (e.message || e.name);
      }
    }
    sel.onchange = () => start(sel.value);
    dlg.querySelector('[data-k=mirror]').onclick = () => { st.mirror = !dlg.classList.contains('mirror'); dlg.classList.toggle('mirror', st.mirror); A.dirty(); };
    snapB.onclick = () => {
      const w = video.videoWidth, h = video.videoHeight; if (!w || !h) return;
      canvas.width = w; canvas.height = h; const g = canvas.getContext('2d');
      // the mirror is only for the preview (it feels natural); the photo itself is the right way round, so writing stays readable
      g.drawImage(video, 0, 0, w, h);
      canvas.hidden = false; video.hidden = true; dlg.classList.add('shot');
      const f = dlg.querySelector('.camflash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
    };
    dlg.querySelector('[data-k=retake]').onclick = () => { canvas.hidden = true; video.hidden = false; dlg.classList.remove('shot'); };
    dlg.querySelector('[data-k=use]').onclick = () => {
      canvas.toBlob(b => {
        if (!b) return A.toast('The photo could not be saved.');
        const name = 'Photo ' + new Date().toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }).replace(/[\\/:]/g, '-') + '.jpg';
        close(); A.insertImage(new File([b], name, { type: 'image/jpeg' }), at.x, at.y);
      }, 'image/jpeg', 0.92);
    };
    start(st.device);
  };
})();
