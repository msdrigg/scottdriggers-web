// Match source line positions to rendered blocks. Between anchors interpolate
// so that long paragraphs, code, and images move smoothly in either direction.
function scrollMap(view, left, right) {
  const maxLeft = left.scrollHeight - left.clientHeight;
  const maxRight = right.scrollHeight - right.clientHeight;
  const pairs = [[0, 0]];
  if (maxLeft <= 0 || maxRight <= 0) return pairs;
  const origin =
    view.documentTop - left.getBoundingClientRect().top + left.scrollTop;
  const offset = right.getBoundingClientRect().top - right.scrollTop;
  const guide = Math.min(left.clientHeight, right.clientHeight) * 0.28;
  for (const block of right.querySelectorAll(
    "article > [data-line], li[data-line], tr[data-line]",
  )) {
    const line = Number(block.dataset.line);
    if (!line || line > view.state.doc.lines || !block.getClientRects().length)
      continue;
    const x =
      origin + view.lineBlockAt(view.state.doc.line(line).from).top - guide;
    const y = block.getBoundingClientRect().top - offset - guide;
    const [a, b] = pairs.at(-1);
    if (x > a + 1 && y > b + 1 && x < maxLeft && y < maxRight)
      pairs.push([x, y]);
  }
  pairs.push([maxLeft, maxRight]);
  return pairs;
}
function interpolate(pairs, position, from) {
  const to = 1 - from;
  for (let i = 1; i < pairs.length; i++) {
    const a = pairs[i - 1],
      b = pairs[i];
    if (b[from] >= position)
      return (
        a[to] + ((position - a[from]) * (b[to] - a[to])) / (b[from] - a[from])
      );
  }
  return pairs.at(-1)[to];
}
export function linkedScroll(view, left, right, active) {
  const panes = [left, right];
  let map,
    frame,
    driver = 0;
  const applied = [null, null];
  function schedule(index) {
    driver = index;
    if (frame || !active()) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!active()) return;
      map ??= scrollMap(view, left, right);
      if (map.length < 2) return;
      const dest = panes[1 - driver];
      const y = interpolate(map, Math.max(0, panes[driver].scrollTop), driver);
      if (Math.abs(dest.scrollTop - y) < 0.5) return;
      dest.scrollTop = y;
      applied[1 - driver] = dest.scrollTop;
    });
  }
  function refresh(index = 0) {
    map = null;
    schedule(index);
  }
  panes.forEach((pane, i) => {
    pane.addEventListener(
      "scroll",
      () => {
        if (!active()) return;
        const expected = applied[i];
        applied[i] = null;
        if (expected !== null && Math.abs(expected - pane.scrollTop) < 1)
          return;
        schedule(i);
      },
      { passive: true },
    );
  });
  const observer = new ResizeObserver(() => refresh(driver));
  for (const node of [left, right, view.dom, right.firstElementChild])
    observer.observe(node);
  return refresh;
}

// Follow a visible block as it reflows between split and full-page preview.
export function readingPosition(reader, split) {
  const scroller = split ? reader : document.scrollingElement;
  if (!scroller.scrollTop) return;
  const guide = innerHeight * 0.4;
  const block = [...reader.querySelectorAll("article > [data-line]")].find(
    (el) => el.getBoundingClientRect().bottom > guide,
  );
  if (!block) return;
  const offset = block.getBoundingClientRect().top;
  return (nextSplit) => {
    const target = nextSplit ? reader : document.scrollingElement;
    target.scrollTop += block.getBoundingClientRect().top - offset;
  };
}
