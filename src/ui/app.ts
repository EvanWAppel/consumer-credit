// The page: a port of the legacy UI script. Markup strings match the legacy ones, minus the
// inline styles (D-006, D-009): computed styles are set through the CSSOM after each render,
// and fixed ones live in src/styles/static.css. All numbers and text come from view() and
// chart(); this module only writes them and handles events.
import { chart, dragK, type El, extent, hoverAt, nearPeriod, TIP_TOP, tipLeft } from "../chart";
import { PRESETS } from "../data/presets";
import { PRODUCT_IDS, PRODUCTS, type ProductId } from "../data/products";
import { SOURCES } from "../data/sources";
import { TIERS } from "../data/tiers";
import { fresh, payMax, payMin, type SimResult, type State } from "../model";
import { load, STORAGE_KEY, save } from "../state";
import { type Saved, type View, view } from "../view";

/** Legacy compares option values loosely (`a==v`); saved state can hold strings. Keep that. */
// biome-ignore lint/suspicious/noDoubleEquals: deliberate, matches legacy's loose comparison
const looseEq = (a: unknown, b: unknown) => a == b;

const rng = (id: string, l: string, min: number, max: number, st: number, v: unknown) =>
  `<div class="f"><label for="${id}"><span>${l}</span><output id="${id}o"></output></label><input type="range" id="${id}" min="${min}" max="${max}" step="${st}" value="${v}"></div>`;
const seg = (id: string, l: string, o: [string | number, string | number][], v: unknown) =>
  `<div class="f"><span class="lab">${l}</span><div class="seg" role="group" aria-label="${l}" data-g="${id}">${o.map(([a, b]) => `<button data-v="${a}" aria-pressed="${looseEq(a, v)}">${b}</button>`).join("")}</div></div>`;

const ASSUMPTION_MAX = { fund: 15, merch: 10, rew: 5, sale: 50 } as const;

/** SVG element specs to markup, as the legacy chart() string built it. */
const svg = (e: El): string =>
  `<${e.tag}${Object.entries(e.attrs)
    .map(([k, v]) => ` ${k}="${v}"`)
    .join("")}>${e.text ?? ""}${(e.children ?? []).map(svg).join("")}</${e.tag}>`;

/** Read saved state; storage can be missing or throw (private modes), and then nothing loads. */
function readSaved(win: Window): string | null {
  try {
    return win.localStorage.getItem(STORAGE_KEY);
  } catch (e) {
    console.debug("consumer-credit: storage unavailable", e);
    return null;
  }
}

export function mount(doc: Document): void {
  const win = doc.defaultView as Window & typeof globalThis;
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => doc.getElementById(id) as T;
  const st: Saved = load(readSaved(win));
  /** The last stop point, reused when "Stop paying" is pressed again; not saved. */
  let kLast: number | null = st.K;
  let v: View;
  let base: SimResult;
  let cur: SimResult;

  // Static parts rendered once from data.
  $("prods").innerHTML = PRODUCT_IDS.map(
    (i) => `<button data-p="${i}">${PRODUCTS[i].n}<span>${PRODUCTS[i].s}</span></button>`,
  ).join("");
  const src = $("src");
  for (const parts of SOURCES) {
    const li = doc.createElement("li");
    for (const part of parts) {
      if (typeof part === "string") li.append(part);
      else {
        const a = doc.createElement("a");
        a.href = part.href;
        a.textContent = part.text;
        li.append(a);
      }
    }
    src.append("\n", li);
  }

  function ctl(): void {
    const S = st.S;
    const d = PRODUCTS[S.id];
    const defer = d.kind === "rev" && d.defer;
    $("ctl").innerHTML =
      rng(
        "amt",
        S.id === "auto"
          ? "Amount borrowed for the car"
          : d.kind === "bnpl" || d.kind === "rev"
            ? "Purchase"
            : "Amount borrowed",
        d.amt[0],
        d.amt[1],
        d.amt[2],
        S.amt,
      ) +
      (d.kind === "pay" || d.kind === "bnpl" || defer
        ? ""
        : seg(
            "tier",
            "Credit score",
            TIERS.map((t, i) => [i, t[0]]),
            S.tier,
          )) +
      (d.kind === "rev" || d.kind === "inst"
        ? rng("apr", "Interest rate", S.id === "auto" ? 2 : 5, 36, 0.01, S.apr)
        : "") +
      (d.kind === "rev"
        ? seg(
            "mode",
            "How you repay",
            [
              ["full", defer ? "Clear in 12 mo" : "In full"],
              ["fixed", "Fixed"],
              ["min", "Minimum"],
            ],
            S.mode,
          ) +
          `<div id="payw">${rng("pay", "Monthly payment", payMin(S), payMax(S), 5, S.pay)}</div>`
        : "") +
      (d.kind === "inst"
        ? seg(
            "term",
            "Length in months",
            d.terms.map((t) => [t, t]),
            S.term,
          )
        : "") +
      (d.kind === "pay" ? rng("roll", "Times you roll it over", 0, 12, 1, S.roll) : "") +
      rng("lates", "Payments you make late", 0, d.kind === "bnpl" ? 3 : 6, 1, S.lates) +
      `<div class="f"><span class="lab">Try an example</span><div class="seg" data-g="pre">${PRESETS.map((x, i) => `<button data-v="${i}">${x.label}</button>`).join("")}</div></div>`;
    // The browser pulls the payment into the slider's range; keep what it settled on.
    const pay = doc.getElementById("pay") as HTMLInputElement | null;
    if (pay) S.pay = +pay.value;
    const lab = {
      fund: "Issuer's cost of money, % a year",
      svc:
        d.kind === "pay"
          ? "Staff cost per rollover, $"
          : d.kind === "bnpl"
            ? "Payment processing, % of purchase"
            : "Running the account, % of balance a year",
      setup:
        d.kind === "pay"
          ? "Cost to make the loan, $"
          : d.kind === "bnpl"
            ? "Underwriting, % of purchase"
            : "Setup and sales cost, % of loan",
      merch:
        d.kind === "bnpl"
          ? "Merchant and partner fees, %"
          : S.id === "store"
            ? "Fee the store pays, %"
            : "Interchange fee, % of purchase",
      rew: "Rewards, % of purchase",
      sale: "Bad debt sells for, cents per $",
    };
    const max = {
      ...ASSUMPTION_MAX,
      svc: d.kind === "pay" ? 40 : 10,
      setup: d.kind === "pay" ? 60 : 10,
    };
    $("asm").innerHTML = (Object.keys(lab) as (keyof typeof lab)[])
      .filter((x) => d.a[x] > 0)
      .map((x) => rng(`a_${x}`, lab[x], 0, max[x], 0.1, st.AS[S.id][x]))
      .join("");
  }

  const bar = (el: Element | null | undefined, width: number, prop: string, color: string) => {
    const s = (el as HTMLElement).style;
    s.width = `${width}%`;
    s.setProperty(prop, color);
  };

  function ledger(id: string, l: View["you"]): void {
    const box = $(id);
    box.innerHTML =
      l.rows
        .map((r) => `<div class="row"><span>${r.label}</span><span>${r.value}</span><i></i></div>`)
        .join("") +
      `<div class="row tot"><span>${l.total.label}</span><span>${l.total.value}</span></div>`;
    l.rows.forEach((r, i) => {
      bar(box.children[i]?.querySelector("i"), r.width, "--c", r.color);
    });
  }

  function draw(): void {
    const S = st.S;
    v = view(st);
    st.K = v.K;
    base = v.base;
    cur = v.cur;
    for (const b of doc.querySelectorAll<HTMLElement>("#prods button"))
      b.setAttribute("aria-pressed", String(b.dataset.p === S.id));
    for (const [id, text] of Object.entries(v.outputs)) {
      const o = doc.getElementById(`${id}o`);
      if (o) o.textContent = text;
    }
    const payw = doc.getElementById("payw");
    if (payw) payw.hidden = v.payHidden;

    for (const [id, text] of Object.entries(v.readout)) $(id).textContent = text;
    const dbtn = $("dbtn");
    dbtn.textContent = v.stop.label;
    dbtn.setAttribute("aria-pressed", String(v.stop.pressed));
    const k = $<HTMLInputElement>("k");
    k.min = String(v.stop.min);
    k.max = String(v.stop.max);
    k.value = String(v.stop.value);
    $("kbox").style.visibility = v.stop.visible ? "" : "hidden";
    $("kout").textContent = v.stop.out;
    $("say").textContent = v.say;

    ledger("youRows", v.you);
    ledger("issRows", v.issuer);
    $("wsub").textContent = v.wsub;

    $("dsec").hidden = v.defaults == null;
    // While paying, legacy leaves the old lists in place, hidden.
    if (v.defaults) {
      const li = (xs: string[]) => xs.map((y) => `<li>${y}</li>`).join("");
      $("dy").innerHTML = li(v.defaults.you);
      $("di").innerHTML = li(v.defaults.issuer);
    }

    $("pch").textContent = v.pros.title;
    $("pc").innerHTML = v.pros.panels
      .map(
        (p) =>
          `<div class="panel"><h3>${p.title}</h3><p class="mute sm">Benefits</p><ul>${p.yes.map((x) => `<li>${x}</li>`).join("")}</ul><p class="mute sm">Drawbacks</p><ul>${p.no.map((x) => `<li>${x}</li>`).join("")}</ul></div>`,
      )
      .join("");

    const p = v.portfolio;
    $("psub").textContent = p.sub;
    $<HTMLInputElement>("p").value = String(p.share);
    $("pout").textContent = p.out;
    const scale = $("scale");
    scale.innerHTML = `<div class="bar"></div><div class="ok"></div><div class="be ${p.breakEven.right ? "r" : ""}"><span>${p.breakEven.text}</span></div><div class="pt ${p.point.right ? "r" : ""}"><span>${p.point.text}</span></div>`;
    const [, ok, be, pt] = scale.children as unknown as HTMLElement[];
    if (ok) ok.style.width = `${p.okWidth}%`;
    if (be) be.style.left = `${p.breakEven.left}%`;
    if (pt) pt.style.left = `${p.point.left}%`;
    $("b3").innerHTML = p.totals
      .map((t) => `<div><b>${t.value}</b><span class="mute">${t.label}</span></div>`)
      .join("");

    const cmp = $("cmp");
    cmp.innerHTML =
      `<div class="cr hd"><span></span><span>Costs you</span><span>Issuer earns if repaid</span><span>Issuer's result if you default</span></div>` +
      v.compare
        .map(
          (r) =>
            `<div class="cr"><b>${r.name}</b>${r.cells.map((c) => `<div>${c.text}<i></i></div>`).join("")}</div>`,
        )
        .join("");
    v.compare.forEach((r, i) => {
      const cells = cmp.children[i + 1]?.querySelectorAll("i") ?? [];
      r.cells.forEach((c, j) => {
        bar(cells[j], c.width, "background", c.color);
      });
    });

    $("tb").innerHTML = v.table
      .map(
        ([when, ...cells]) =>
          `<tr><td>${when}</td>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`,
      )
      .join("");
    drawChart();
    try {
      win.localStorage.setItem(STORAGE_KEY, save(st));
    } catch (e) {
      console.debug("consumer-credit: could not save", e);
    }
  }

  // Chart, hover and drag.
  const sv = doc.getElementById("ch") as unknown as SVGSVGElement;
  let W = 0;
  const input = () => ({ S: st.S, base, cur, K: st.K });
  function drawChart(): void {
    W = sv.clientWidth;
    const H = sv.clientHeight;
    if (!W || !cur) return;
    sv.innerHTML = chart(input(), W, H).map(svg).join("");
  }
  const near = (e: PointerEvent) =>
    nearPeriod(e.clientX - sv.getBoundingClientRect().left, W, extent(input()));
  let drag = false;
  sv.addEventListener("pointerdown", (e) => {
    if ((e.target as Element).closest("#hd")) {
      drag = true;
      try {
        sv.setPointerCapture(e.pointerId);
      } catch (err) {
        console.debug("consumer-credit: no pointer capture", err);
      }
      $("tip").style.display = "none";
    }
  });
  sv.addEventListener("pointermove", (e) => {
    const t = near(e);
    if (drag) {
      st.K = dragK(st.S, t);
      draw();
      kLast = st.K;
      return;
    }
    const at = hoverAt(input(), W, t);
    const cross = doc.getElementById("cross");
    cross?.setAttribute("x1", String(at.x));
    cross?.setAttribute("x2", String(at.x));
    cross?.setAttribute("visibility", "visible");
    const tp = $("tip");
    tp.innerHTML = at.tip;
    tp.style.display = "block";
    tp.style.left = `${tipLeft(at.x, W, tp.offsetWidth)}px`;
    tp.style.top = `${TIP_TOP}px`;
  });
  const up = () => {
    drag = false;
  };
  sv.addEventListener("pointerup", up);
  sv.addEventListener("pointercancel", up);
  sv.addEventListener("pointerleave", () => {
    $("tip").style.display = "none";
    doc.getElementById("cross")?.setAttribute("visibility", "hidden");
  });
  new win.ResizeObserver(() => drawChart()).observe(sv);

  // Controls.
  $("prods").addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLElement>("button");
    if (!b) return;
    st.S = fresh(b.dataset.p as ProductId, st.S.tier);
    st.K = null;
    kLast = null;
    ctl();
    draw();
  });
  $("ctl").addEventListener("input", (e) => {
    const el = e.target as HTMLInputElement;
    const S = st.S as unknown as Record<string, number> & State;
    S[el.id] = +el.value;
    const pay = doc.getElementById("pay") as HTMLInputElement | null;
    if (el.id === "amt" && pay) {
      pay.min = String(payMin(S));
      pay.max = String(payMax(S));
      S.pay = +pay.value;
    }
    if (el.id === "apr" && pay) {
      pay.min = String(payMin(S));
      S.pay = +pay.value;
    }
    draw();
  });
  $("ctl").addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLElement>("button");
    if (!b) return;
    const g = b.parentElement?.dataset.g ?? "";
    const val = b.dataset.v ?? "";
    if (g === "pre") {
      const x = PRESETS[+val];
      if (!x) return;
      st.S = { ...fresh(x.product, x.tier), ...x.set };
      st.K = x.k ?? null;
      kLast = st.K;
      ctl();
    } else {
      const S = st.S as unknown as Record<string, unknown> & State;
      S[g] = g === "mode" ? val : +val;
      if (g === "tier") st.S.apr = PRODUCTS[st.S.id].apr[st.S.tier];
      ctl();
      doc.querySelector<HTMLElement>(`[data-g="${g}"] [data-v="${val}"]`)?.focus();
    }
    draw();
  });
  $("asm").addEventListener("input", (e) => {
    const el = e.target as HTMLInputElement;
    const a = st.AS[st.S.id] as unknown as Record<string, number>;
    a[el.id.slice(2)] = +el.value;
    draw();
  });
  $("reset").addEventListener("click", () => {
    st.AS[st.S.id] = { ...PRODUCTS[st.S.id].a };
    delete st.PD[st.S.id];
    ctl();
    draw();
  });
  $("p").addEventListener("input", (e) => {
    st.PD[st.S.id] = +(e.target as HTMLInputElement).value;
    draw();
  });
  $("k").addEventListener("input", (e) => {
    st.K = +(e.target as HTMLInputElement).value;
    kLast = st.K;
    draw();
  });
  $("dbtn").addEventListener("click", () => {
    st.K =
      st.K == null
        ? (kLast ?? Math.max(PRODUCTS[st.S.id].kind === "bnpl" ? 1 : 0, Math.floor(base.n / 3)))
        : null;
    draw();
  });

  ctl();
  draw();
}
