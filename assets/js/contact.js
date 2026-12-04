(() => {
  const form = document.querySelector("[data-contact-form]");
  if (!form) return;

  const statusEl = form.querySelector("[data-form-status]");
  const mode = form.getAttribute("data-contact-mode") || "whatsapp-and-phone";
  const endpoint = (form.getAttribute("data-endpoint") || "").trim();

  if (mode === "form-netlify") {
    return;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!statusEl) return;

    const formData = new FormData(form);
    const nome = String(formData.get("nome") || "").trim();
    const contatto = String(formData.get("contatto") || "").trim();
    const messaggio = String(formData.get("messaggio") || "").trim();

    if (!nome || !contatto || !messaggio) {
      statusEl.textContent = "Compila nome, recapito e messaggio prima di inviare.";
      return;
    }

    if (mode === "mailto" || !endpoint) {
      const targetEmail = form.getAttribute("data-mailto") || "info@esempio.it";
      const subject = encodeURIComponent(`Richiesta dal sito da ${nome}`);
      const body = encodeURIComponent(`Nome: ${nome}\nRecapito: ${contatto}\n\n${messaggio}`);
      window.location.href = `mailto:${targetEmail}?subject=${subject}&body=${body}`;
      statusEl.textContent = "Apertura del client email in corso...";
      return;
    }

    statusEl.textContent = "Invio in corso...";

    try {
      const payload =
        mode === "form-web3forms"
          ? { access_key: endpoint, nome, contatto, messaggio }
          : Object.fromEntries(formData.entries());

      const targetUrl =
        mode === "form-web3forms" ? "https://api.web3forms.com/submit" : endpoint;

      const response = await fetch(targetUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error("Errore di invio");
      }

      form.reset();
      statusEl.textContent = "Richiesta inviata! Ti risponderemo il prima possibile.";
    } catch {
      statusEl.textContent =
        "Impossibile inviare ora. Scrivici su WhatsApp o chiamaci direttamente.";
    }
  });
})();
