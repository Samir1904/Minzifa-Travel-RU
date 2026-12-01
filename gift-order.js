(() => {
  "use strict";

  const order = document.querySelector("#gift-order-form");
  if (!order) return;

  const deliveryHint = document.querySelector("#gift-delivery-hint");
  const recipientEmail = order.elements.namedItem("recipientEmail");
  const giftChoice = order.elements.namedItem("giftChoice");
  const denominations = {
    bronze: "Bronze ($100)",
    silver: "Silver ($250)",
    gold: "Gold ($500)",
    platinum: "Platinum ($1,500)",
    custom: "Custom",
  };

  const previewParts = [...document.querySelectorAll("[data-gift-preview]")];
  for (const part of previewParts) {
    const input = order.elements.namedItem(part.dataset.giftPreview);
    const render = () => { part.textContent = input.value.trim(); };
    input.addEventListener("input", render);
    render();
  }

  function updateDelivery() {
    const direct = order.elements.namedItem("delivery").value === "recipient";
    recipientEmail.hidden = !direct;
    recipientEmail.disabled = !direct;
    recipientEmail.required = direct;
    deliveryHint.textContent = direct
      ? "We’ll send the certificate directly to the recipient’s email address."
      : "We’ll send the certificate to your email address. You can then print it out and give it to the recipient in person.";
  }

  order.addEventListener("change", (event) => {
    if (event.target.name === "delivery") updateDelivery();
  });
  updateDelivery();

  document.addEventListener("click", (event) => {
    const choice = event.target.closest("[data-gift-choice]");
    if (!choice || !Object.hasOwn(denominations, choice.dataset.giftChoice)) return;
    giftChoice.value = choice.dataset.giftChoice;
    const selected = order.querySelector('input[name="giftChoice"]:checked');
    selected?.dispatchEvent(new Event("change", { bubbles: true }));
  });

  const dialog = document.querySelector("#gift-request-dialog");
  const request = document.querySelector("#gift-request-form");
  const customLabel = request.querySelector("[data-gift-custom]");
  const amount = request.elements.namedItem("amount");

  order.addEventListener("submit", (event) => {
    event.preventDefault();
    const custom = giftChoice.value === "custom";
    customLabel.hidden = !custom;
    amount.required = custom;
    amount.disabled = !custom;
    dialog.showModal();
    if (custom) amount.focus();
  });

  request.querySelector("[data-gift-close]").addEventListener("click", () => dialog.close());
  request.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!order.reportValidity() || !request.reportValidity()) return;

    const data = new FormData(order);
    const choice = data.get("giftChoice");
    const name = choice === "custom"
      ? `Custom (${amount.value} USD)`
      : denominations[choice];
    const direct = data.get("delivery") === "recipient";
    const subject = "Gift certificate request — Minzifa Travel";
    const body = [
      `Gift certificate: ${name}`,
      `Recipient: ${data.get("recipient")}`,
      `Sender: ${data.get("sender")}`,
      `Delivery: ${direct ? "Send to the recipient" : "I’ll collect it myself"}`,
      `Your email: ${data.get("email")}`,
      ...(direct ? [`Recipient’s email: ${data.get("recipientEmail")}`] : []),
      "",
      data.get("message") ? `Gift message: ${data.get("message")}` : "",
    ].join("\n");

    location.href = `${order.getAttribute("action")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    dialog.close();
  });
})();
