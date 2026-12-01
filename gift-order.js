(() => {
  "use strict";

  const order = document.querySelector("#gift-order-form");
  if (!order) return;

  const deliveryHint = document.querySelector("#gift-delivery-hint");
  const recipientEmail = order.elements.namedItem("recipientEmail");
  const giftChoice = order.elements.namedItem("giftChoice");
  const denominations = {
    bronze: "Бронзовый ($100)",
    silver: "Серебряный ($250)",
    gold: "Золотой ($500)",
    platinum: "Платиновый ($1,500)",
    custom: "Свой номинал",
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
      ? "Мы отправим сертификат напрямую на электронную почту получателя."
      : "Мы отправим сертификат на вашу почту. Вы сможете распечатать его и вручить получателю лично.";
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
      ? `Своя сумма (${amount.value} USD)`
      : denominations[choice];
    const direct = data.get("delivery") === "recipient";
    const subject = "Запрос подарочного сертификата — Minzifa Travel";
    const body = [
      `Подарочный сертификат: ${name}`,
      `Получатель: ${data.get("recipient")}`,
      `Отправитель: ${data.get("sender")}`,
      `Доставка: ${direct ? "Отправить получателю" : "Отправить мне"}`,
      `Ваша почта: ${data.get("email")}`,
      ...(direct ? [`Почта получателя: ${data.get("recipientEmail")}`] : []),
      "",
      data.get("message") ? `Поздравление: ${data.get("message")}` : "",
    ].join("\n");

    location.href = `${order.getAttribute("action")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    dialog.close();
  });
})();
