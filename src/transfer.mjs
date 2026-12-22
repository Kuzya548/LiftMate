// Dependencies are supplied by the page. No module-level state, storage or navigation.
export function connectCalculators({
  max, plates, strength, sendToPlates, sendToStrength, reset
}) {
  const events = new AbortController();
  const onClick = (button, action) => button.addEventListener('click', event => {
    event.preventDefault();
    action();
  }, {signal: events.signal});

  function send(receiver) {
    const kg = max.getResultKg();
    if (Number.isFinite(kg) && kg > 0) receiver(kg);
  }
  onClick(sendToPlates, () => send(kg => plates.setTargetKg(kg)));
  onClick(sendToStrength, () => send(kg => strength.setLiftKg(kg)));
  onClick(reset, () => {
    for (const component of [max, plates, strength]) component.reset();
  });
  return () => events.abort();
}
