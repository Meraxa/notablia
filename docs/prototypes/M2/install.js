// Mocks the browser's install dialog (APP-2, APP-3).
const offer = document.getElementById("offer-install");
const button = document.getElementById("install");
const dialog = document.getElementById("install-dialog");
const installed = () => sessionStorage.getItem("proto-installed") === "yes";
function update() {
  button.hidden = !offer.checked || installed();
}
offer.addEventListener("change", update);
button.addEventListener("click", () => dialog.showModal());
document.getElementById("install-confirm").addEventListener("click", () => {
  sessionStorage.setItem("proto-installed", "yes");
  dialog.close();
  update();
});
document.getElementById("install-cancel").addEventListener("click", () => dialog.close());
document.getElementById("reset-install").addEventListener("click", () => {
  sessionStorage.removeItem("proto-installed");
  update();
});
update();
