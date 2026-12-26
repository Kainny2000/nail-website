const CSRF =
  document.cookie
    .split("; ")
    .find((r) => r.startsWith("__nail_csrf="))
    ?.split("=")[1] ?? "";
var isTouchDevice = "ontouchstart" in window || (navigator.maxTouchPoints || 0) > 0;

function doLogout() {
  fetch("/api/auth/logout", {
    method: "POST",
    headers: { "X-CSRF-Token": CSRF, "Content-Type": "application/json" },
    body: JSON.stringify({}),
  }).then(function () {
    window.location.href = "/admin";
  });
}

window.doLogout = doLogout;

function toast(msg, type) {
  type = type || "info";
  var c = document.getElementById("toast-container");
  var el = document.createElement("div");
  el.className = "toast toast-" + type;
  el.textContent = msg;
  c.appendChild(el);
  setTimeout(function () {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.3s";
    setTimeout(function () {
      el.remove();
    }, 300);
  }, 3000);
}

function openModal(dialog) {
  if (!dialog) return;
  if (typeof dialog.showModal === "function") {
    if (!dialog.open) dialog.showModal();
  } else {
    dialog.setAttribute("open", "");
  }
}

function closeModal(dialog) {
  if (!dialog) return;
  if (typeof dialog.close === "function") {
    dialog.close();
  } else {
    dialog.removeAttribute("open");
  }
}

document.querySelectorAll(".admin-modal").forEach(function (dialog) {
  dialog.addEventListener("click", function (e) {
    if (e.target === dialog) closeModal(dialog);
  });
  dialog.querySelectorAll("[data-close-dialog]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      closeModal(dialog);
    });
  });
});

document.querySelectorAll(".admin-tab").forEach(function (tab) {
  tab.addEventListener("click", function () {
    document.querySelectorAll(".admin-tab").forEach(function (t) {
      t.classList.remove("active");
    });
    tab.classList.add("active");
    document.querySelectorAll(".tab-content").forEach(function (tc) {
      tc.classList.remove("active");
    });
    var target = document.getElementById(tab.dataset.tab);
    if (target) target.classList.add("active");
    if (tab.dataset.tab === "tab-manager") loadImageGrid();
    if (tab.dataset.tab === "tab-presson") loadPressOn();
    if (tab.dataset.tab === "tab-services") loadServices();
  });
});

var uploadZone = document.getElementById("upload-zone");
var fileInput = document.getElementById("file-input");
var previewList = document.getElementById("preview-list");
var progressBar = document.getElementById("progress-bar");
var progressFill = document.getElementById("progress-fill");
var uploadErrors = document.getElementById("upload-errors");
var btnUpload = document.getElementById("btn-upload");
var btnClear = document.getElementById("btn-clear-upload");
var pendingFiles = [];

if (uploadZone) {
  uploadZone.addEventListener("click", function () {
    fileInput.click();
  });
  uploadZone.addEventListener("dragover", function (e) {
    e.preventDefault();
    uploadZone.classList.add("drag-over");
  });
  uploadZone.addEventListener("dragleave", function () {
    uploadZone.classList.remove("drag-over");
  });
  uploadZone.addEventListener("drop", function (e) {
    e.preventDefault();
    uploadZone.classList.remove("drag-over");
    addFiles(Array.from(e.dataTransfer.files));
  });
  fileInput.addEventListener("change", function () {
    addFiles(Array.from(fileInput.files));
  });
}

function addFiles(files) {
  for (var i = 0; i < files.length; i++) {
    var f = files[i];
    var dup = pendingFiles.some(function (p) {
      return p.name === f.name && p.size === f.size;
    });
    if (dup) continue;
    if (f.size > 8 * 1024 * 1024) {
      toast(f.name + " is too large (>8MB)", "error");
      continue;
    }
    pendingFiles.push(f);
  }
  renderPreviews();
}

function removeFile(idx) {
  pendingFiles.splice(idx, 1);
  renderPreviews();
}

function renderPreviews() {
  btnUpload.disabled = pendingFiles.length === 0;
  btnClear.style.display = pendingFiles.length > 0 ? "inline-flex" : "none";
  var html = "";
  for (var i = 0; i < pendingFiles.length; i++) {
    var f = pendingFiles[i];
    var url = URL.createObjectURL(f);
    html +=
      '<div class="upload-preview-item"><img src="' +
      url +
      '" alt="' +
      f.name +
      '" /><button class="upload-preview-remove" data-idx="' +
      i +
      '">&times;</button><div class="upload-preview-name">' +
      f.name +
      "</div></div>";
  }
  previewList.innerHTML = html;
  previewList.querySelectorAll(".upload-preview-remove").forEach(function (btn) {
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      removeFile(parseInt(btn.dataset.idx));
    });
  });
}

if (btnClear)
  btnClear.addEventListener("click", function () {
    pendingFiles = [];
    renderPreviews();
    fileInput.value = "";
  });

if (btnUpload)
  btnUpload.addEventListener("click", async function () {
    if (pendingFiles.length === 0) return;
    var checked = document.querySelectorAll("input[name='upload-sections']:checked");
    var sections =
      Array.from(checked)
        .map(function (cb) {
          return cb.value;
        })
        .join(",") || "slideshow,gallery,presson";
    var alt = document.getElementById("upload-alt").value.trim();
    progressBar.style.display = "block";
    progressFill.style.width = "0%";
    uploadErrors.innerHTML = "";
    btnUpload.disabled = true;
    var uploaded = 0;
    var errors = [];
    for (var i = 0; i < pendingFiles.length; i++) {
      var file = pendingFiles[i];
      try {
        var fd = new FormData();
        fd.append("file", file);
        fd.append("alt", alt);
        fd.append("sections", sections);
        var res = await fetch("/api/images", {
          method: "POST",
          headers: { "X-CSRF-Token": CSRF },
          body: fd,
        });
        var data = await res.json();
        if (!res.ok) throw new Error(data.error || "Upload failed");
        uploaded++;
        progressFill.style.width = (uploaded / pendingFiles.length) * 100 + "%";
      } catch (err) {
        errors.push({ filename: file.name, error: err.message });
      }
    }
    if (uploaded > 0)
      toast("Uploaded " + uploaded + " image" + (uploaded > 1 ? "s" : ""), "success");
    if (errors.length > 0) {
      uploadErrors.innerHTML = errors
        .map(function (e) {
          return '<div class="upload-error-item">' + e.filename + ": " + e.error + "</div>";
        })
        .join("");
    }
    progressBar.style.display = "none";
    btnUpload.disabled = false;
    pendingFiles = [];
    renderPreviews();
    fileInput.value = "";
    document.getElementById("upload-alt").value = "";
  });

var allImages = [];
var dragOrderChanged = false;
var desktopDragging = false;
var imageDragIdx = -1;
var imageSavingOrder = false;
var imageGrid = document.getElementById("image-grid");
var batchActions = document.getElementById("batch-actions");
var batchCount = document.getElementById("batch-count");

var autoScrollTimer = null;
var SCROLL_ZONE = 80;
var SCROLL_MAX_SPEED = 120;

function toggleImageSelection(img, card) {
  img.selected = !img.selected;
  card.classList.toggle("selected", img.selected);
  updateBatchUI();
}

function updateBatchUI() {
  var selected = allImages.filter(function (i) {
    return i.selected;
  });
  if (batchActions) batchActions.classList.toggle("visible", selected.length > 0);
  if (batchCount) batchCount.textContent = selected.length + " selected";
}

function updateSaveOrderButton() {
  var btn = document.getElementById("btn-save-order");
  if (btn) btn.disabled = !dragOrderChanged || imageSavingOrder;
}

async function saveImageOrder() {
  if (!dragOrderChanged || imageSavingOrder) return;
  imageSavingOrder = true;
  updateSaveOrderButton();
  var ids = allImages.map(function (i) {
    return i.id;
  });
  try {
    var res = await fetch("/api/images/order", {
      method: "PUT",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": CSRF },
      body: JSON.stringify({ order: ids }),
    });
    if (!res.ok) {
      var errBody = {};
      try {
        errBody = await res.json();
      } catch (ignored) {}
      throw new Error(errBody.error || "Failed");
    }
    var data = await res.json();
    if (data.items && data.items.length) {
      var orderById = {};
      data.items.forEach(function (it, idx) {
        orderById[it.id] = idx;
      });
      allImages.forEach(function (img) {
        if (orderById[img.id] != null) img.orderRank = orderById[img.id];
      });
      allImages.sort(function (a, b) {
        var ra = a.orderRank == null ? Number.MAX_SAFE_INTEGER : a.orderRank;
        var rb = b.orderRank == null ? Number.MAX_SAFE_INTEGER : b.orderRank;
        return ra - rb;
      });
    }
    dragOrderChanged = false;
    toast("Order saved", "success");
    await refreshImageOrderFromServer();
  } catch (err) {
    toast("Failed to save order", "error");
  } finally {
    imageSavingOrder = false;
    updateSaveOrderButton();
    if (!dragOrderChanged) renderImageGrid();
  }
}

async function refreshImageOrderFromServer() {
  try {
    var res = await fetch("/api/images");
    if (!res.ok) return;
    var data = await res.json();
    var byId = {};
    allImages.forEach(function (img) {
      byId[img.id] = img;
    });
    allImages = (data.items || []).map(function (item) {
      item.selected = byId[item.id] ? byId[item.id].selected : false;
      return item;
    });
    renderImageGrid();
  } catch (err) {
    /* keep the local order if the refresh fails */
  }
}

var btnSaveOrder = document.getElementById("btn-save-order");
if (btnSaveOrder)
  btnSaveOrder.addEventListener("click", function () {
    saveImageOrder();
  });

async function loadImageGrid() {
  if (allImages.length > 0) {
    renderImageGrid();
    return;
  }
  try {
    var res = await fetch("/api/images");
    if (!res.ok) throw new Error("Failed");
    var data = await res.json();
    allImages = data.items.map(function (i) {
      i.selected = false;
      return i;
    });
    renderImageGrid();
  } catch (err) {
    if (imageGrid) imageGrid.innerHTML = '<div class="empty-state">Failed to load</div>';
  }
}

function renderImageGrid() {
  if (!imageGrid) return;
  if (allImages.length === 0) {
    imageGrid.innerHTML = '<div class="empty-state">No images yet. Upload some first.</div>';
    return;
  }
  var html = "";
  for (var idx = 0; idx < allImages.length; idx++) {
    var img = allImages[idx];
    var barns = ["slideshow", "gallery", "presson"]
      .map(function (s) {
        var on = img.sections.indexOf(s) >= 0;
        return (
          '<span class="section-badge ' +
          (on ? "section-badge-on" : "section-badge-off") +
          '" data-idx="' +
          idx +
          '" data-section="' +
          s +
          '">' +
          s +
          "</span>"
        );
      })
      .join("");
    html +=
      '<div class="image-card ' +
      (img.selected ? "selected" : "") +
      '" data-idx="' +
      idx +
      '" draggable="true">' +
      '<span class="drag-handle" data-drag-handle="true"></span>' +
      '<img class="image-card-thumb" src="' +
      img.url +
      '" alt="' +
      img.alt +
      '" loading="lazy" draggable="false" />' +
      '<div class="image-card-body">' +
      '<div class="image-card-name" title="' +
      img.filename +
      '">' +
      img.filename +
      "</div>" +
      '<div class="image-card-sections">' +
      barns +
      "</div>" +
      '<div class="image-card-actions">' +
      '<button class="btn btn-secondary btn-sm btn-delete" data-idx="' +
      idx +
      '">Delete</button>' +
      "</div>" +
      '<div class="image-card-alt" data-idx="' +
      idx +
      '" title="Click to edit alt text">' +
      (img.alt || "Click to edit alt") +
      "</div>" +
      "</div></div>";
  }
  imageGrid.innerHTML = html;

  imageGrid.querySelectorAll(".image-card").forEach(function (card) {
    card.addEventListener("click", function (e) {
      if (e.target.closest(".section-badge, .btn, .image-card-alt, .drag-handle")) return;
      var idx = parseInt(card.dataset.idx);
      toggleImageSelection(allImages[idx], card);
    });

    card.addEventListener("dragstart", function (e) {
      if (e.target.closest(".section-badge, .btn, .image-card-alt")) {
        e.preventDefault();
        return;
      }
      imageDragIdx = parseInt(card.dataset.idx);
      desktopDragging = true;
      card.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", String(imageDragIdx));
    });

    card.addEventListener("dragend", function () {
      card.classList.remove("dragging");
      imageGrid.querySelectorAll(".image-card").forEach(function (c) {
        c.classList.remove("drag-over");
      });
      imageDragIdx = -1;
      desktopDragging = false;
      stopAutoScroll();
    });
  });

  imageGrid.querySelectorAll(".section-badge").forEach(function (badge) {
    badge.addEventListener("click", async function (e) {
      e.stopPropagation();
      var idx = parseInt(badge.dataset.idx);
      var section = badge.dataset.section;
      var img = allImages[idx];
      var sections;
      if (img.sections.indexOf(section) >= 0) {
        sections = img.sections.filter(function (s) {
          return s !== section;
        });
      } else {
        sections = img.sections.concat([section]);
      }
      if (sections.length === 0) {
        toast("Image must belong to at least one section", "error");
        return;
      }
      try {
        var res = await fetch("/api/images/" + img.id, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", "X-CSRF-Token": CSRF },
          body: JSON.stringify({ sections: sections }),
        });
        if (!res.ok) throw new Error("Failed");
        img.sections = sections;
        renderImageGrid();
      } catch (err) {
        toast("Failed to update sections", "error");
      }
    });
  });

  imageGrid.querySelectorAll(".btn-delete").forEach(function (btn) {
    btn.addEventListener("click", async function (e) {
      e.stopPropagation();
      var idx = parseInt(btn.dataset.idx);
      var img = allImages[idx];
      if (!confirm('Delete "' + img.filename + '"? This cannot be undone.')) return;
      try {
        var res = await fetch("/api/images/" + img.id, {
          method: "DELETE",
          headers: { "X-CSRF-Token": CSRF },
        });
        if (!res.ok) throw new Error("Failed");
        allImages.splice(idx, 1);
        renderImageGrid();
        toast("Image deleted", "info");
      } catch (err) {
        toast("Failed to delete", "error");
      }
    });
  });

  imageGrid.querySelectorAll(".image-card-alt").forEach(function (alt) {
    alt.addEventListener("click", async function (e) {
      e.stopPropagation();
      var idx = parseInt(alt.dataset.idx);
      var img = allImages[idx];
      var newAlt = prompt("Edit alt text:", img.alt || "");
      if (newAlt === null) return;
      try {
        var res = await fetch("/api/images/" + img.id, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", "X-CSRF-Token": CSRF },
          body: JSON.stringify({ alt: newAlt }),
        });
        if (!res.ok) throw new Error("Failed");
        img.alt = newAlt;
        renderImageGrid();
        toast("Alt text updated", "success");
      } catch (err) {
        toast("Failed to update", "error");
      }
    });
  });
  updateBatchUI();
  updateSaveOrderButton();
}

function reorderImageCardsTo(targetIdx, after) {
  if (imageDragIdx < 0 || targetIdx < 0 || targetIdx === imageDragIdx) return;
  var dragged = allImages[imageDragIdx];
  if (!dragged) return;
  var insertIdx = after ? targetIdx + 1 : targetIdx;
  allImages.splice(imageDragIdx, 1);
  if (imageDragIdx < insertIdx) insertIdx--;
  if (insertIdx < 0) insertIdx = 0;
  if (insertIdx > allImages.length) insertIdx = allImages.length;
  allImages.splice(insertIdx, 0, dragged);
  imageDragIdx = -1;
  dragOrderChanged = true;
  updateSaveOrderButton();
  renderImageGrid();
  saveImageOrder();
}

function initImageDesktopDrag() {
  if (!imageGrid) return;

  imageGrid.addEventListener("dragover", function (e) {
    if (imageDragIdx < 0) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    var target = e.target.closest ? e.target.closest(".image-card") : null;
    imageGrid.querySelectorAll(".image-card").forEach(function (c) {
      c.classList.remove("drag-over");
    });
    if (target && parseInt(target.dataset.idx, 10) !== imageDragIdx) {
      target.classList.add("drag-over");
    }
  });

  imageGrid.addEventListener("dragleave", function (e) {
    if (imageDragIdx < 0) return;
    var target = e.target.closest ? e.target.closest(".image-card") : null;
    if (target) target.classList.remove("drag-over");
  });

  imageGrid.addEventListener("drop", function (e) {
    if (imageDragIdx < 0) return;
    e.preventDefault();
    stopAutoScroll();
    desktopDragging = false;
    imageGrid.querySelectorAll(".image-card").forEach(function (c) {
      c.classList.remove("drag-over");
    });
    var target = e.target.closest ? e.target.closest(".image-card") : null;
    if (!target) return;
    var targetIdx = parseInt(target.dataset.idx, 10);
    var rect = target.getBoundingClientRect();
    reorderImageCardsTo(targetIdx, e.clientY > rect.top + rect.height / 2);
  });
}

initImageDesktopDrag();

function handleAutoScroll(clientY) {
  var vh = window.innerHeight;
  var speed;
  if (clientY < SCROLL_ZONE) {
    speed = Math.round(((SCROLL_ZONE - clientY) / SCROLL_ZONE) * SCROLL_MAX_SPEED);
    startAutoScroll(-speed);
  } else if (clientY > vh - SCROLL_ZONE) {
    speed = Math.round(((clientY - (vh - SCROLL_ZONE)) / SCROLL_ZONE) * SCROLL_MAX_SPEED);
    startAutoScroll(speed);
  } else {
    stopAutoScroll();
  }
}

function startAutoScroll(speed) {
  if (autoScrollTimer) return;
  autoScrollTimer = setInterval(function () {
    window.scrollBy(0, speed);
  }, 16);
}

function stopAutoScroll() {
  if (autoScrollTimer) {
    clearInterval(autoScrollTimer);
    autoScrollTimer = null;
  }
}

var touchDrag = { timer: null, idx: -1, clone: null, sx: 0, sy: 0, moved: false, active: false };

function initTouchImageDrag() {
  if (!isTouchDevice || !imageGrid) return;

  imageGrid.addEventListener(
    "touchstart",
    function (e) {
      var card = e.target.closest(".image-card");
      if (!card || e.target.closest(".btn, .section-badge, .image-card-alt")) return;
      var t = e.touches[0];
      touchDrag.idx = parseInt(card.dataset.idx);
      touchDrag.sx = t.clientX;
      touchDrag.sy = t.clientY;
      touchDrag.moved = false;
      touchDrag.active = false;
      clearTimeout(touchDrag.timer);
      touchDrag.timer = setTimeout(function () {
        touchDrag.active = true;
        card.classList.add("touch-dragging");
        var rect = card.getBoundingClientRect();
        var cloneEl = card.cloneNode(true);
        cloneEl.classList.add("touch-drag-clone");
        cloneEl.style.position = "fixed";
        cloneEl.style.left = rect.left + "px";
        cloneEl.style.top = rect.top + "px";
        cloneEl.style.width = rect.width + "px";
        cloneEl.style.zIndex = "9999";
        cloneEl.style.pointerEvents = "none";
        cloneEl.style.transition = "none";
        document.body.appendChild(cloneEl);
        touchDrag.clone = cloneEl;
      }, 200);
    },
    { passive: true },
  );

  imageGrid.addEventListener(
    "touchmove",
    function (e) {
      if (!touchDrag.active || !touchDrag.clone) return;
      e.preventDefault();
      var t = e.touches[0];
      touchDrag.moved = true;
      handleAutoScroll(t.clientY);
      var w = touchDrag.clone.offsetWidth;
      touchDrag.clone.style.left = t.clientX - w / 2 + "px";
      touchDrag.clone.style.top = t.clientY - 50 + "px";

      imageGrid.querySelectorAll(".image-card").forEach(function (c) {
        c.classList.remove("touch-drag-over");
      });
      touchDrag.clone.style.display = "none";
      var el = document.elementFromPoint(t.clientX, t.clientY);
      touchDrag.clone.style.display = "";
      var targetCard = el ? el.closest(".image-card") : null;
      if (targetCard && parseInt(targetCard.dataset.idx) !== touchDrag.idx) {
        targetCard.classList.add("touch-drag-over");
      }
    },
    { passive: false },
  );

  imageGrid.addEventListener("touchend", function (e) {
    clearTimeout(touchDrag.timer);
    stopAutoScroll();
    if (touchDrag.clone) {
      touchDrag.clone.remove();
      touchDrag.clone = null;
    }

    imageGrid.querySelectorAll(".image-card").forEach(function (c) {
      c.classList.remove("touch-dragging", "touch-drag-over");
    });

    if (!touchDrag.active || !touchDrag.moved) {
      touchDrag.idx = -1;
      touchDrag.active = false;
      return;
    }

    var t = e.changedTouches[0];
    var el = document.elementFromPoint(t.clientX, t.clientY);
    var targetCard = el ? el.closest(".image-card") : null;
    var targetIdx = targetCard ? parseInt(targetCard.dataset.idx) : -1;

    if (targetIdx >= 0 && targetIdx !== touchDrag.idx) {
      var rect = targetCard.getBoundingClientRect();
      imageDragIdx = touchDrag.idx;
      reorderImageCardsTo(targetIdx, t.clientY > rect.top + rect.height / 2);
    }

    touchDrag.idx = -1;
    touchDrag.active = false;
    touchDrag.moved = false;
  });

  imageGrid.addEventListener("touchcancel", function () {
    clearTimeout(touchDrag.timer);
    stopAutoScroll();
    if (touchDrag.clone) {
      touchDrag.clone.remove();
      touchDrag.clone = null;
    }
    imageGrid.querySelectorAll(".image-card").forEach(function (c) {
      c.classList.remove("touch-dragging", "touch-drag-over");
    });
    touchDrag.idx = -1;
    touchDrag.active = false;
    touchDrag.moved = false;
  });
}

initTouchImageDrag();

document.addEventListener("dragover", function (e) {
  if (!desktopDragging) return;
  handleAutoScroll(e.clientY);
});

document.addEventListener("dragend", function () {
  stopAutoScroll();
  desktopDragging = false;
});

var btnBatchDelete = document.getElementById("btn-batch-delete");
if (btnBatchDelete)
  btnBatchDelete.addEventListener("click", async function () {
    var selected = allImages.filter(function (i) {
      return i.selected;
    });
    if (selected.length === 0) return;
    if (
      !confirm(
        "Delete " +
          selected.length +
          " image" +
          (selected.length > 1 ? "s" : "") +
          "? This cannot be undone.",
      )
    )
      return;
    var deleted = 0;
    for (var i = 0; i < selected.length; i++) {
      try {
        await fetch("/api/images/" + selected[i].id, {
          method: "DELETE",
          headers: { "X-CSRF-Token": CSRF },
        });
        deleted++;
      } catch (err) {}
    }
    allImages = allImages.filter(function (i) {
      return !i.selected;
    });
    renderImageGrid();
    toast("Deleted " + deleted + " image" + (deleted > 1 ? "s" : ""), "info");
  });

var btnBatchSections = document.getElementById("btn-batch-sections");
if (btnBatchSections)
  btnBatchSections.addEventListener("click", async function () {
    var selected = allImages.filter(function (i) {
      return i.selected;
    });
    if (selected.length === 0) return;
    var input = prompt("Enter sections (slideshow,gallery,presson):");
    if (!input) return;
    var parts = input
      .split(",")
      .map(function (s) {
        return s.trim().toLowerCase();
      })
      .filter(function (s) {
        return s === "slideshow" || s === "gallery" || s === "presson";
      });
    if (parts.length === 0) {
      toast("No valid sections", "error");
      return;
    }
    var updated = 0;
    for (var i = 0; i < selected.length; i++) {
      try {
        await fetch("/api/images/" + selected[i].id, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", "X-CSRF-Token": CSRF },
          body: JSON.stringify({ sections: parts }),
        });
        selected[i].sections = parts;
        updated++;
      } catch (err) {}
    }
    renderImageGrid();
    toast("Updated " + updated + " image" + (updated > 1 ? "s" : ""), "success");
  });

var pressOnCards = [];
var pressOnImages = [];
var poDragOrderChanged = false;
var poDragIdx = -1;
var poSavingOrder = false;

function updatePoSaveOrderButton() {
  var btn = document.getElementById("btn-po-save-order");
  if (btn) btn.disabled = !poDragOrderChanged || poSavingOrder;
}

async function savePressOnOrder() {
  if (!poDragOrderChanged || poSavingOrder) return;
  poSavingOrder = true;
  updatePoSaveOrderButton();
  var ids = pressOnCards.map(function (c) {
    return c.id;
  });
  try {
    var res = await fetch("/api/press-on/order", {
      method: "PUT",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": CSRF },
      body: JSON.stringify({ order: ids }),
    });
    if (!res.ok) {
      var errBody = {};
      try {
        errBody = await res.json();
      } catch (ignored) {}
      throw new Error(errBody.error || "Failed");
    }
    var data = await res.json();
    if (data.items && data.items.length) {
      var byId = {};
      data.items.forEach(function (it) {
        byId[it.id] = it.order;
      });
      pressOnCards.forEach(function (c) {
        if (byId[c.id] != null) c.order = byId[c.id];
      });
      pressOnCards.sort(function (a, b) {
        return a.order - b.order;
      });
    }
    poDragOrderChanged = false;
    toast("Card order saved", "success");
  } catch (err) {
    toast("Failed to save card order", "error");
  } finally {
    poSavingOrder = false;
    updatePoSaveOrderButton();
    if (!poDragOrderChanged) renderPressOnList();
  }
}

var btnPoSaveOrder = document.getElementById("btn-po-save-order");
if (btnPoSaveOrder)
  btnPoSaveOrder.addEventListener("click", function () {
    savePressOnOrder();
  });

async function loadPressOn() {
  try {
    var cardsRes = await fetch("/api/press-on");
    var imgsRes = await fetch("/api/images");
    pressOnCards = (await cardsRes.json()).items || [];
    pressOnImages = ((await imgsRes.json()).items || []).filter(function (i) {
      return (i.sections || []).indexOf("presson") >= 0;
    });
    renderPressOnList();
    renderImagePicker();
  } catch (err) {
    var list = document.getElementById("presson-list");
    if (list) list.innerHTML = '<div class="empty-state">Failed to load</div>';
  }
}

function renderImagePicker() {
  var picker = document.getElementById("po-image-picker");
  if (!picker) return;
  var html = "";
  for (var i = 0; i < pressOnImages.length; i++) {
    var img = pressOnImages[i];
    html +=
      '<img class="image-picker-item" src="' +
      img.url +
      '" alt="' +
      img.alt +
      '" data-id="' +
      img.id +
      '" />';
  }
  if (html === "")
    html =
      '<span style="color:var(--admin-muted);font-size:0.8rem;padding:8px">No images with "presson" section</span>';
  picker.innerHTML = html;
  picker.querySelectorAll(".image-picker-item").forEach(function (el) {
    el.addEventListener("click", function () {
      picker.querySelectorAll(".image-picker-item").forEach(function (x) {
        x.classList.remove("selected");
      });
      el.classList.add("selected");
      document.getElementById("po-imageId").value = el.dataset.id;
    });
  });
}

function renderPressOnList() {
  var list = document.getElementById("presson-list");
  if (!list) return;
  if (!pressOnCards.length) {
    list.innerHTML = '<div class="empty-state">No cards yet. Click New Card to create one.</div>';
    return;
  }
  var html = "";
  for (var i = 0; i < pressOnCards.length; i++) {
    var c = pressOnCards[i];
    var img = null;
    for (var j = 0; j < pressOnImages.length; j++) {
      if (pressOnImages[j].id === c.imageId) {
        img = pressOnImages[j];
        break;
      }
    }
    var thumb = img
      ? '<img class="presson-card-thumb" src="' +
        img.url +
        '" alt="' +
        c.name +
        '" draggable="false" />'
      : '<div class="presson-card-thumb-placeholder">No image</div>';
    html +=
      '<div class="presson-card-item" data-idx="' +
      i +
      '" draggable="true">' +
      '<span class="drag-handle po-drag-handle" data-po-drag-handle="true"></span>' +
      thumb +
      '<div class="presson-card-info"><h4>' +
      c.name +
      "</h4><p>" +
      (c.description || "No description") +
      "</p></div>" +
      '<div class="presson-card-price">' +
      (c.price || "-") +
      "</div>" +
      '<div class="btn-group"><button class="btn btn-secondary btn-sm btn-po-edit" data-id="' +
      c.id +
      '">Edit</button><button class="btn btn-danger btn-sm btn-po-delete" data-id="' +
      c.id +
      '">Delete</button></div>' +
      "</div>";
  }
  list.innerHTML = html;

  list.querySelectorAll(".presson-card-item").forEach(function (card) {
    card.addEventListener("click", function (e) {
      if (e.target.closest(".btn, .po-drag-handle")) return;
    });

    card.addEventListener("dragstart", function (e) {
      if (e.target.closest(".btn")) {
        e.preventDefault();
        return;
      }
      poDragIdx = parseInt(card.dataset.idx, 10);
      desktopDragging = true;
      card.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", String(poDragIdx));
    });

    card.addEventListener("dragend", function () {
      card.classList.remove("dragging");
      list.querySelectorAll(".presson-card-item").forEach(function (c) {
        c.classList.remove("drag-over");
      });
      poDragIdx = -1;
      desktopDragging = false;
      stopAutoScroll();
    });
  });

  list.querySelectorAll(".btn-po-edit").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var card = null;
      for (var k = 0; k < pressOnCards.length; k++) {
        if (pressOnCards[k].id === btn.dataset.id) {
          card = pressOnCards[k];
          break;
        }
      }
      if (!card) return;
      openPressOnEdit(card);
    });
  });
  list.querySelectorAll(".btn-po-delete").forEach(function (btn) {
    btn.addEventListener("click", async function () {
      if (!confirm("Delete this card?")) return;
      try {
        await fetch("/api/press-on/" + btn.dataset.id, {
          method: "DELETE",
          headers: { "X-CSRF-Token": CSRF },
        });
        pressOnCards = pressOnCards.filter(function (c) {
          return c.id !== btn.dataset.id;
        });
        renderPressOnList();
        toast("Card deleted", "info");
      } catch (err) {
        toast("Failed to delete", "error");
      }
    });
  });
  updatePoSaveOrderButton();
}

function reorderPressOnCardsTo(targetIdx, after) {
  if (poDragIdx < 0 || targetIdx < 0 || targetIdx === poDragIdx) return;
  var dragged = pressOnCards[poDragIdx];
  if (!dragged) return;
  var insertIdx = after ? targetIdx + 1 : targetIdx;
  pressOnCards.splice(poDragIdx, 1);
  if (poDragIdx < insertIdx) insertIdx--;
  if (insertIdx < 0) insertIdx = 0;
  if (insertIdx > pressOnCards.length) insertIdx = pressOnCards.length;
  pressOnCards.splice(insertIdx, 0, dragged);
  poDragIdx = -1;
  poDragOrderChanged = true;
  updatePoSaveOrderButton();
  renderPressOnList();
  savePressOnOrder();
}

function initPressOnDesktopDrag() {
  var list = document.getElementById("presson-list");
  if (!list) return;

  list.addEventListener("dragover", function (e) {
    if (poDragIdx < 0) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    var target = e.target.closest ? e.target.closest(".presson-card-item") : null;
    list.querySelectorAll(".presson-card-item").forEach(function (c) {
      c.classList.remove("drag-over");
    });
    if (target && parseInt(target.dataset.idx, 10) !== poDragIdx) {
      target.classList.add("drag-over");
    }
  });

  list.addEventListener("dragleave", function (e) {
    if (poDragIdx < 0) return;
    var target = e.target.closest ? e.target.closest(".presson-card-item") : null;
    if (target) target.classList.remove("drag-over");
  });

  list.addEventListener("drop", function (e) {
    if (poDragIdx < 0) return;
    e.preventDefault();
    stopAutoScroll();
    desktopDragging = false;
    list.querySelectorAll(".presson-card-item").forEach(function (c) {
      c.classList.remove("drag-over");
    });
    var target = e.target.closest ? e.target.closest(".presson-card-item") : null;
    if (!target) return;
    var targetIdx = parseInt(target.dataset.idx, 10);
    var rect = target.getBoundingClientRect();
    reorderPressOnCardsTo(targetIdx, e.clientY > rect.top + rect.height / 2);
  });
}

initPressOnDesktopDrag();

var pressOnModal = document.getElementById("presson-modal");
if (pressOnModal) pressOnModal.addEventListener("close", resetPressOnForm);

var btnPoNew = document.getElementById("btn-po-new");
if (btnPoNew)
  btnPoNew.addEventListener("click", function () {
    openPressOnCreate();
  });

function openPressOnCreate() {
  resetPressOnForm();
  openModal(pressOnModal);
  var nameInput = document.getElementById("po-name");
  if (nameInput) nameInput.focus();
}

function openPressOnEdit(card) {
  resetPressOnForm();
  document.getElementById("po-edit-id").value = card.id;
  document.getElementById("po-name").value = card.name || "";
  document.getElementById("po-price").value = card.price || "";
  document.getElementById("po-description").value = card.description || "";
  document.getElementById("po-imageId").value = card.imageId || "";
  document.querySelectorAll(".image-picker-item").forEach(function (item) {
    item.classList.toggle("selected", item.dataset.id === card.imageId);
  });
  document.getElementById("po-modal-title").textContent = "Edit Card";
  document.getElementById("po-submit-btn").textContent = "Save Changes";
  openModal(pressOnModal);
}

var pressOnForm = document.getElementById("presson-create-form");
if (pressOnForm)
  pressOnForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    var editId = document.getElementById("po-edit-id").value;
    var name = document.getElementById("po-name").value.trim();
    var price = document.getElementById("po-price").value.trim();
    var description = document.getElementById("po-description").value.trim();
    var imageId = document.getElementById("po-imageId").value;
    if (!name) {
      toast("Name is required", "error");
      return;
    }
    var submitBtn = document.getElementById("po-submit-btn");
    if (submitBtn) submitBtn.disabled = true;
    try {
      var method = editId ? "PATCH" : "POST";
      var url = editId ? "/api/press-on/" + editId : "/api/press-on";
      var res = await fetch(url, {
        method: method,
        headers: { "Content-Type": "application/json", "X-CSRF-Token": CSRF },
        body: JSON.stringify({
          name: name,
          price: price,
          description: description,
          imageId: imageId,
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed");
      var data = await res.json();
      if (editId) {
        for (var i = 0; i < pressOnCards.length; i++) {
          if (pressOnCards[i].id === editId) {
            pressOnCards[i] = data.item;
            break;
          }
        }
        toast("Card updated", "success");
      } else {
        pressOnCards.push(data.item);
        toast("Card created", "success");
      }
      renderPressOnList();
      closeModal(pressOnModal);
      resetPressOnForm();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

function resetPressOnForm() {
  document.getElementById("po-edit-id").value = "";
  document.getElementById("po-name").value = "";
  document.getElementById("po-price").value = "";
  document.getElementById("po-description").value = "";
  document.getElementById("po-imageId").value = "";
  document.querySelectorAll(".image-picker-item").forEach(function (x) {
    x.classList.remove("selected");
  });
  document.getElementById("po-modal-title").textContent = "New Card";
  document.getElementById("po-submit-btn").textContent = "Add Card";
  document.getElementById("po-submit-btn").disabled = false;
}

var poTouchDrag = { timer: null, idx: -1, clone: null, sx: 0, sy: 0, moved: false, active: false };

function initPoTouchDrag() {
  var list = document.getElementById("presson-list");
  if (!isTouchDevice || !list) return;

  list.addEventListener(
    "touchstart",
    function (e) {
      var card = e.target.closest(".presson-card-item");
      if (!card || e.target.closest(".btn, .btn-po-edit, .btn-po-delete")) return;
      var t = e.touches[0];
      poTouchDrag.idx = parseInt(card.dataset.idx);
      poTouchDrag.sx = t.clientX;
      poTouchDrag.sy = t.clientY;
      poTouchDrag.moved = false;
      poTouchDrag.active = false;
      clearTimeout(poTouchDrag.timer);
      poTouchDrag.timer = setTimeout(function () {
        poTouchDrag.active = true;
        card.classList.add("touch-dragging");
        var rect = card.getBoundingClientRect();
        var cloneEl = card.cloneNode(true);
        cloneEl.classList.add("touch-drag-clone");
        cloneEl.style.position = "fixed";
        cloneEl.style.left = rect.left + "px";
        cloneEl.style.top = rect.top + "px";
        cloneEl.style.width = rect.width + "px";
        cloneEl.style.zIndex = "9999";
        cloneEl.style.pointerEvents = "none";
        cloneEl.style.transition = "none";
        document.body.appendChild(cloneEl);
        poTouchDrag.clone = cloneEl;
      }, 200);
    },
    { passive: true },
  );

  list.addEventListener(
    "touchmove",
    function (e) {
      if (!poTouchDrag.active || !poTouchDrag.clone) return;
      e.preventDefault();
      var t = e.touches[0];
      poTouchDrag.moved = true;
      handleAutoScroll(t.clientY);
      var w = poTouchDrag.clone.offsetWidth;
      poTouchDrag.clone.style.left = t.clientX - w / 2 + "px";
      poTouchDrag.clone.style.top = t.clientY - 50 + "px";

      list.querySelectorAll(".presson-card-item").forEach(function (c) {
        c.classList.remove("touch-drag-over");
      });
      poTouchDrag.clone.style.display = "none";
      var el = document.elementFromPoint(t.clientX, t.clientY);
      poTouchDrag.clone.style.display = "";
      var targetCard = el ? el.closest(".presson-card-item") : null;
      if (targetCard && parseInt(targetCard.dataset.idx) !== poTouchDrag.idx) {
        targetCard.classList.add("touch-drag-over");
      }
    },
    { passive: false },
  );

  list.addEventListener("touchend", function (e) {
    clearTimeout(poTouchDrag.timer);
    stopAutoScroll();
    if (poTouchDrag.clone) {
      poTouchDrag.clone.remove();
      poTouchDrag.clone = null;
    }

    list.querySelectorAll(".presson-card-item").forEach(function (c) {
      c.classList.remove("touch-dragging", "touch-drag-over");
    });

    if (!poTouchDrag.active || !poTouchDrag.moved) {
      poTouchDrag.idx = -1;
      poTouchDrag.active = false;
      return;
    }

    var t = e.changedTouches[0];
    var el = document.elementFromPoint(t.clientX, t.clientY);
    var targetCard = el ? el.closest(".presson-card-item") : null;
    var targetIdx = targetCard ? parseInt(targetCard.dataset.idx) : -1;

    if (targetIdx >= 0 && targetIdx !== poTouchDrag.idx) {
      var rect = targetCard.getBoundingClientRect();
      poDragIdx = poTouchDrag.idx;
      reorderPressOnCardsTo(targetIdx, t.clientY > rect.top + rect.height / 2);
    }

    poTouchDrag.idx = -1;
    poTouchDrag.active = false;
    poTouchDrag.moved = false;
  });

  list.addEventListener("touchcancel", function () {
    clearTimeout(poTouchDrag.timer);
    stopAutoScroll();
    if (poTouchDrag.clone) {
      poTouchDrag.clone.remove();
      poTouchDrag.clone = null;
    }
    list.querySelectorAll(".presson-card-item").forEach(function (c) {
      c.classList.remove("touch-dragging", "touch-drag-over");
    });
    poTouchDrag.idx = -1;
    poTouchDrag.active = false;
    poTouchDrag.moved = false;
  });
}

initPoTouchDrag();

var serviceCards = [];
var serviceCategories = [];
var serviceModal = document.getElementById("service-modal");
var categoryModal = document.getElementById("category-modal");

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getCategory(id) {
  for (var i = 0; i < serviceCategories.length; i++) {
    if (serviceCategories[i].id === id) return serviceCategories[i];
  }
  return null;
}

function getCategoryName(id) {
  var category = getCategory(id);
  return category ? category.name : id;
}

function countServicesInCategory(id) {
  var count = 0;
  for (var i = 0; i < serviceCards.length; i++) {
    if (serviceCards[i].category === id) count++;
  }
  return count;
}

async function loadServices() {
  try {
    var results = await Promise.all([fetch("/api/services"), fetch("/api/service-categories")]);
    if (!results[0].ok || !results[1].ok) throw new Error("Failed to load services");
    var data = await Promise.all([results[0].json(), results[1].json()]);
    serviceCards = data[0].items || [];
    serviceCategories = data[1].items || [];
    renderServicesList();
    renderCategoryManager();
  } catch (err) {
    var list = document.getElementById("services-list");
    if (list) list.innerHTML = '<div class="empty-state">Failed to load</div>';
  }
}

function renderServicesList() {
  var list = document.getElementById("services-list");
  if (!list) return;
  if (!serviceCards.length) {
    list.innerHTML = '<div class="empty-state">No service cards available.</div>';
    return;
  }
  var html = "";
  for (var i = 0; i < serviceCards.length; i++) {
    var s = serviceCards[i];
    html +=
      '<div class="service-card-item" data-id="' +
      escapeHtml(s.id) +
      '">' +
      '<img class="service-card-icon" src="' +
      escapeHtml(s.icon) +
      '" alt="" />' +
      '<div class="service-card-info"><h4>' +
      escapeHtml(s.name) +
      "</h4><p>" +
      escapeHtml(s.description || "No description") +
      "</p></div>" +
      '<div class="service-card-meta">' +
      '<span class="service-card-price">$' +
      escapeHtml(s.price) +
      "</span>" +
      '<span class="service-card-category">' +
      escapeHtml(getCategoryName(s.category)) +
      "</span>" +
      "</div>" +
      '<div class="btn-group"><button class="btn btn-secondary btn-sm btn-sv-edit" data-id="' +
      escapeHtml(s.id) +
      '">Edit</button></div>' +
      "</div>";
  }
  list.innerHTML = html;
  list.querySelectorAll(".btn-sv-edit").forEach(function (btn) {
    btn.addEventListener("click", function () {
      editService(btn.dataset.id);
    });
  });
}

function populateServiceCategoryOptions(selectedId) {
  var select = document.getElementById("sv-category");
  if (!select) return;
  var found = false;
  var html = "";
  for (var i = 0; i < serviceCategories.length; i++) {
    var category = serviceCategories[i];
    if (category.id === selectedId) found = true;
    html +=
      '<option value="' + escapeHtml(category.id) + '">' + escapeHtml(category.name) + "</option>";
  }
  if (selectedId && !found) {
    html +=
      '<option value="' +
      escapeHtml(selectedId) +
      '">' +
      escapeHtml(selectedId) +
      " (missing)</option>";
  }
  if (!html) html = '<option value="">No categories available</option>';
  select.innerHTML = html;
  if (selectedId) {
    select.value = selectedId;
  } else if (serviceCategories.length) {
    select.value = serviceCategories[0].id;
  }
}

function fillServiceForm(card) {
  document.getElementById("sv-id").value = card.id;
  document.getElementById("sv-name").value = card.name || "";
  document.getElementById("sv-description").value = card.description || "";
  document.getElementById("sv-price").value = card.price != null ? card.price : "";
  document.getElementById("sv-icon").value = card.icon || "/icons/Hard_nails.svg";
  populateServiceCategoryOptions(card.category || "");
  document.getElementById("sv-addon").checked = !!card.isAddon;
}

function resetServiceForm() {
  document.getElementById("sv-id").value = "";
  document.getElementById("sv-name").value = "";
  document.getElementById("sv-description").value = "";
  document.getElementById("sv-price").value = "";
  document.getElementById("sv-addon").checked = false;
  populateServiceCategoryOptions("");
  document.getElementById("sv-submit-btn").disabled = true;
  document.getElementById("btn-sv-reset").disabled = true;
}

if (serviceModal) serviceModal.addEventListener("close", resetServiceForm);

function editService(id) {
  var card = null;
  for (var i = 0; i < serviceCards.length; i++) {
    if (serviceCards[i].id === id) {
      card = serviceCards[i];
      break;
    }
  }
  if (!card) return;
  fillServiceForm(card);
  document.getElementById("sv-modal-title").textContent = "Edit Service";
  document.getElementById("sv-submit-btn").disabled = false;
  document.getElementById("btn-sv-reset").disabled = false;
  openModal(serviceModal);
}

var serviceForm = document.getElementById("service-edit-form");
if (serviceForm)
  serviceForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    var id = document.getElementById("sv-id").value;
    if (!id) {
      toast("Select a card to edit first", "error");
      return;
    }
    var name = document.getElementById("sv-name").value.trim();
    if (!name) {
      toast("Title is required", "error");
      return;
    }
    var category = document.getElementById("sv-category").value;
    if (!category) {
      toast("Choose a category for this service", "error");
      return;
    }
    var priceValue = document.getElementById("sv-price").value;
    var payload = {
      name: name,
      description: document.getElementById("sv-description").value.trim(),
      price: priceValue === "" ? 0 : parseInt(priceValue, 10) || 0,
      icon: document.getElementById("sv-icon").value,
      category: category,
      isAddon: document.getElementById("sv-addon").checked,
    };
    var submitBtn = document.getElementById("sv-submit-btn");
    if (submitBtn) submitBtn.disabled = true;
    try {
      var res = await fetch("/api/services/" + id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": CSRF },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed");
      var data = await res.json();
      replaceServiceCard(data.item);
      renderServicesList();
      closeModal(serviceModal);
      toast("Card updated", "success");
    } catch (err) {
      toast(err.message, "error");
      if (submitBtn) submitBtn.disabled = false;
    }
  });

var btnSvReset = document.getElementById("btn-sv-reset");
if (btnSvReset)
  btnSvReset.addEventListener("click", async function () {
    var id = document.getElementById("sv-id").value;
    if (!id) return;
    if (!confirm("Reset this card to its default title and body?")) return;
    btnSvReset.disabled = true;
    try {
      var res = await fetch("/api/services/" + id, {
        method: "DELETE",
        headers: { "X-CSRF-Token": CSRF },
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed");
      var data = await res.json();
      replaceServiceCard(data.item);
      renderServicesList();
      fillServiceForm(data.item);
      toast("Card reset to default", "info");
    } catch (err) {
      toast(err.message, "error");
    } finally {
      if (serviceModal && serviceModal.open) btnSvReset.disabled = false;
    }
  });

function renderCategoryManager() {
  var list = document.getElementById("category-manager-list");
  if (!list) return;
  if (!serviceCategories.length) {
    list.innerHTML = '<div class="empty-state">No categories yet. Add one above.</div>';
    return;
  }
  var html = "";
  for (var i = 0; i < serviceCategories.length; i++) {
    var category = serviceCategories[i];
    var usage = countServicesInCategory(category.id);
    html +=
      '<div class="category-manager-item" data-id="' +
      escapeHtml(category.id) +
      '">' +
      '<div class="category-manager-fields">' +
      '<div class="form-group"><label>Name</label><input class="form-input cat-name" maxlength="100" value="' +
      escapeHtml(category.name) +
      '" /></div>' +
      '<div class="form-group"><label>Description</label><input class="form-input cat-description" maxlength="500" value="' +
      escapeHtml(category.description) +
      '" /></div>' +
      "</div>" +
      '<div class="category-manager-meta">' +
      '<label class="section-checkbox"><input type="checkbox" class="cat-plus"' +
      (category.showPricePlus ? " checked" : "") +
      ' /> Show "+" on prices</label>' +
      '<span class="category-usage">' +
      usage +
      " service" +
      (usage === 1 ? "" : "s") +
      "</span>" +
      "</div>" +
      '<div class="category-manager-actions">' +
      '<button type="button" class="btn btn-secondary cat-up"' +
      (i === 0 ? " disabled" : "") +
      ">Move up</button>" +
      '<button type="button" class="btn btn-secondary cat-down"' +
      (i === serviceCategories.length - 1 ? " disabled" : "") +
      ">Move down</button>" +
      '<button type="button" class="btn btn-primary cat-save">Save</button>' +
      '<button type="button" class="btn btn-danger cat-delete">Delete</button>' +
      "</div>" +
      "</div>";
  }
  list.innerHTML = html;
  list.querySelectorAll(".category-manager-item").forEach(function (item, index) {
    var id = item.dataset.id;
    var saveBtn = item.querySelector(".cat-save");
    var deleteBtn = item.querySelector(".cat-delete");
    var upBtn = item.querySelector(".cat-up");
    var downBtn = item.querySelector(".cat-down");

    if (saveBtn)
      saveBtn.addEventListener("click", async function () {
        var nameInput = item.querySelector(".cat-name");
        var descriptionInput = item.querySelector(".cat-description");
        var plusInput = item.querySelector(".cat-plus");
        var name = nameInput ? nameInput.value.trim() : "";
        if (!name) {
          toast("Category name is required", "error");
          return;
        }
        saveBtn.disabled = true;
        try {
          var res = await fetch("/api/service-categories/" + encodeURIComponent(id), {
            method: "PATCH",
            headers: { "Content-Type": "application/json", "X-CSRF-Token": CSRF },
            body: JSON.stringify({
              name: name,
              description: descriptionInput ? descriptionInput.value.trim() : "",
              showPricePlus: !!(plusInput && plusInput.checked),
            }),
          });
          if (!res.ok) throw new Error((await res.json()).error || "Failed");
          var data = await res.json();
          for (var k = 0; k < serviceCategories.length; k++) {
            if (serviceCategories[k].id === id) {
              serviceCategories[k] = data.item;
              break;
            }
          }
          renderCategoryManager();
          renderServicesList();
          toast("Category updated", "success");
        } catch (err) {
          toast(err.message, "error");
          saveBtn.disabled = false;
        }
      });

    if (deleteBtn)
      deleteBtn.addEventListener("click", async function () {
        var category = getCategory(id);
        if (!category) return;
        if (!confirm('Delete category "' + category.name + '"?')) return;
        deleteBtn.disabled = true;
        try {
          var res = await fetch("/api/service-categories/" + encodeURIComponent(id), {
            method: "DELETE",
            headers: { "X-CSRF-Token": CSRF },
          });
          if (!res.ok) throw new Error((await res.json()).error || "Failed");
          serviceCategories = serviceCategories.filter(function (item) {
            return item.id !== id;
          });
          renderCategoryManager();
          renderServicesList();
          toast("Category deleted", "info");
        } catch (err) {
          toast(err.message, "error");
          deleteBtn.disabled = false;
        }
      });

    if (upBtn)
      upBtn.addEventListener("click", function () {
        if (index <= 0) return;
        var current = serviceCategories[index];
        serviceCategories[index] = serviceCategories[index - 1];
        serviceCategories[index - 1] = current;
        renderCategoryManager();
        saveCategoryOrder();
      });

    if (downBtn)
      downBtn.addEventListener("click", function () {
        if (index >= serviceCategories.length - 1) return;
        var current = serviceCategories[index];
        serviceCategories[index] = serviceCategories[index + 1];
        serviceCategories[index + 1] = current;
        renderCategoryManager();
        saveCategoryOrder();
      });
  });
}

var categoryOrderSaving = false;
var categoryOrderDirty = false;

async function saveCategoryOrder() {
  categoryOrderDirty = true;
  if (categoryOrderSaving) return;
  categoryOrderSaving = true;
  try {
    while (categoryOrderDirty) {
      categoryOrderDirty = false;
      var ids = serviceCategories.map(function (category) {
        return category.id;
      });
      var res = await fetch("/api/service-categories/order", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": CSRF },
        body: JSON.stringify({ order: ids }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed");
      var data = await res.json();
      if (data.items && !categoryOrderDirty) serviceCategories = data.items;
    }
    renderCategoryManager();
    toast("Category order saved", "success");
  } catch (err) {
    categoryOrderDirty = false;
    toast(err.message || "Failed to save category order", "error");
    await loadServices();
  } finally {
    categoryOrderSaving = false;
  }
}

var btnSvCategories = document.getElementById("btn-sv-categories");
if (btnSvCategories)
  btnSvCategories.addEventListener("click", function () {
    renderCategoryManager();
    openModal(categoryModal);
  });

var categoryCreateForm = document.getElementById("category-create-form");
if (categoryCreateForm)
  categoryCreateForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    var nameInput = document.getElementById("cat-new-name");
    var descriptionInput = document.getElementById("cat-new-description");
    var plusInput = document.getElementById("cat-new-plus");
    var submitBtn = document.getElementById("cat-new-submit");
    var name = nameInput.value.trim();
    if (!name) {
      toast("Category name is required", "error");
      return;
    }
    submitBtn.disabled = true;
    try {
      var res = await fetch("/api/service-categories", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": CSRF },
        body: JSON.stringify({
          name: name,
          description: descriptionInput.value.trim(),
          showPricePlus: plusInput.checked,
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed");
      var data = await res.json();
      serviceCategories.push(data.item);
      categoryCreateForm.reset();
      renderCategoryManager();
      renderServicesList();
      toast("Category added", "success");
      nameInput.focus();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      submitBtn.disabled = false;
    }
  });

function replaceServiceCard(item) {
  if (!item) return;
  for (var i = 0; i < serviceCards.length; i++) {
    if (serviceCards[i].id === item.id) {
      serviceCards[i] = item;
      return;
    }
  }
}
