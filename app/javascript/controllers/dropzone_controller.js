import { Controller } from "@hotwired/stimulus";

// Manages the list of PDFs to upload. Shows the drop zone while the list is
// empty, then an ordered list the user can reorder (drag handle or up/down
// buttons), trim, or extend. The list starts in natural name order
// ("page-2" before "page-10"). Every change is written back into the real
// `<input type="file" name="pdf[files][]" multiple>`, so the browser submits
// the files in list order and the server merges them in that order.
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const byName = (a, b) => collator.compare(a.name, b.name);

export default class extends Controller {
  static targets = [
    "dropzone", "fileInput", "addInput", "list", "items", "rowTemplate",
    "header", "count", "order", "sortButton", "warning",
  ];
  static values = {
    countOne: String,
    countOther: String,
    sorted: String,
    custom: String,
  };

  connect() {
    if (!this.hasFileInputTarget) return;
    this.files = [];
    this.sorted = true;
    this.dragIndex = null;
    this.form = this.element.closest("form") || this.element;
    this.boundFormChange = (event) => {
      if (event.target.name === "pdf[two_sided_flipped]") this.renderWarning();
    };
    this.form.addEventListener("change", this.boundFormChange);
    this.fileInputTarget.addEventListener("change", () => this.replaceFiles(this.fileInputTarget.files));
    this.render();
  }

  disconnect() {
    this.form?.removeEventListener("change", this.boundFormChange);
  }

  // --- Adding files ----------------------------------------------------------

  dragOver(event) {
    if (!this.isFileDrag(event)) return;
    event.preventDefault();
    event.currentTarget.classList.add("is-dragover");
  }

  dragLeave(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      event.currentTarget.classList.remove("is-dragover");
    }
  }

  drop(event) {
    if (!this.isFileDrag(event)) return;
    event.preventDefault();
    event.currentTarget.classList.remove("is-dragover");
    this.addFiles(event.dataTransfer.files);
  }

  openAddPicker(event) {
    event.preventDefault();
    this.addInputTarget.click();
  }

  addPicked() {
    this.addFiles(this.addInputTarget.files);
    this.addInputTarget.value = "";
  }

  replaceFiles(fileList) {
    this.files = [];
    this.sorted = true;
    this.addFiles(fileList);
  }

  addFiles(fileList) {
    const pdfs = Array.from(fileList || []).filter((file) => this.isPdf(file));
    if (pdfs.length === 0) return;
    this.files = this.files.concat(pdfs);
    if (this.sorted) this.files.sort(byName);
    this.sync();
  }

  // --- Ordering --------------------------------------------------------------

  sortByName(event) {
    event?.preventDefault();
    this.files.sort(byName);
    this.sorted = true;
    this.sync();
  }

  moveUp(event) {
    const index = this.indexOf(event);
    this.move(index, index - 1);
  }

  moveDown(event) {
    const index = this.indexOf(event);
    this.move(index, index + 1);
  }

  remove(event) {
    event.preventDefault();
    this.files.splice(this.indexOf(event), 1);
    this.sync();
  }

  rowDragStart(event) {
    const row = event.target.closest("li");
    if (!row) return;
    this.dragIndex = Number(row.dataset.index);
    row.classList.add("is-dragging");
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(this.dragIndex));
  }

  rowDragOver(event) {
    if (this.dragIndex === null) return;
    const row = event.target.closest("li");
    if (!row) return;
    event.preventDefault();
    this.clearDropMarks();
    const box = row.getBoundingClientRect();
    row.classList.add(event.clientY < box.top + box.height / 2 ? "drop-before" : "drop-after");
  }

  rowDrop(event) {
    if (this.dragIndex === null) return;
    const row = event.target.closest("li");
    if (!row) return;
    event.preventDefault();
    let to = Number(row.dataset.index);
    if (row.classList.contains("drop-after")) to += 1;
    if (this.dragIndex < to) to -= 1;
    const from = this.dragIndex;
    this.dragIndex = null;
    this.move(from, to);
  }

  rowDragEnd() {
    this.dragIndex = null;
    this.clearDropMarks();
    this.itemsTarget.querySelectorAll(".is-dragging").forEach((row) => row.classList.remove("is-dragging"));
  }

  move(from, to) {
    if (to < 0 || to >= this.files.length || from === to) return;
    const [file] = this.files.splice(from, 1);
    this.files.splice(to, 0, file);
    this.sorted = this.files.every((file, i) => i === 0 || byName(this.files[i - 1], file) <= 0);
    this.sync();
  }

  // --- Two-sided warning -----------------------------------------------------

  uncheckTwoSided(event) {
    event.preventDefault();
    const box = this.twoSidedCheckbox();
    if (!box) return;
    box.checked = false;
    box.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // --- Rendering -------------------------------------------------------------

  sync() {
    const transfer = new DataTransfer();
    this.files.forEach((file) => transfer.items.add(file));
    this.fileInputTarget.files = transfer.files;
    this.render();
  }

  render() {
    const hasFiles = this.files.length > 0;
    const several = this.files.length > 1;
    this.dropzoneTarget.hidden = hasFiles;
    this.listTarget.hidden = !hasFiles;
    this.headerTarget.hidden = !several;
    this.countTarget.textContent = (several ? this.countOtherValue : this.countOneValue)
      .replace("%{count}", this.files.length);
    this.orderTarget.textContent = this.sorted ? this.sortedValue : this.customValue;
    this.sortButtonTarget.disabled = this.sorted;
    this.renderRows(several);
    this.renderWarning();
  }

  renderRows(several) {
    this.itemsTarget.replaceChildren(
      ...this.files.map((file, index) => {
        const row = this.rowTemplateTarget.content.firstElementChild.cloneNode(true);
        row.dataset.index = index;
        row.draggable = several;
        row.querySelector("[data-field=position]").textContent = index + 1;
        row.querySelector("[data-field=name]").textContent = file.name;
        row.querySelector("[data-field=size]").textContent = this.formatSize(file.size);
        row.querySelectorAll("[data-reorder]").forEach((el) => { el.hidden = !several; });
        row.querySelector("[data-field=up]").disabled = index === 0;
        row.querySelector("[data-field=down]").disabled = index === this.files.length - 1;
        return row;
      })
    );
  }

  renderWarning() {
    if (!this.hasWarningTarget) return;
    this.warningTarget.hidden = !(this.files.length > 1 && this.twoSidedCheckbox()?.checked);
  }

  // --- Helpers ---------------------------------------------------------------

  indexOf(event) {
    return Number(event.currentTarget.closest("li").dataset.index);
  }

  clearDropMarks() {
    this.itemsTarget.querySelectorAll(".drop-before, .drop-after")
      .forEach((row) => row.classList.remove("drop-before", "drop-after"));
  }

  twoSidedCheckbox() {
    return this.form.querySelector('input[type="checkbox"][name="pdf[two_sided_flipped]"]');
  }

  isFileDrag(event) {
    return Array.from(event.dataTransfer?.types || []).includes("Files");
  }

  isPdf(file) {
    return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  }

  formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
}
