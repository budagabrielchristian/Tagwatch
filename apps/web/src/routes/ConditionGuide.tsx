import type { ReactNode } from "react";

const CONDITIONS: [string, string][] = [
  ["Nou", "Nefolosit, în ambalajul lui."],
  ["Resigilat", "Desfăcut sau returnat de alt client, apoi pus din nou la vânzare. Poate avea ambalajul deteriorat, urme mici sau accesorii lipsă: magazinul ar trebui să scrie ce anume."],
  ["Recondiționat", "Folosit, apoi verificat și reparat, dacă a fost nevoie, înainte de vânzare."],
  ["Second-hand", "Folosit și vândut așa cum e, de obicei fără reparații."],
];

/** Pe scurt, cu cuvintele noastre, după descrierile de pe flip.ro (12 decembrie 2026). */
const GRADES: [string, string][] = [
  ["Ca nou", "Cel mult urme foarte fine, greu de văzut."],
  ["Excelent", "Zgârieturi fine, care se observă de aproape."],
  ["Foarte bun", "Urme vizibile în mai multe locuri."],
  ["Bun", "Zgârieturi pronunțate, foarte vizibile; uneori și mici îndoituri."],
];

const CHECKS: [string, string][] = [
  ["Garanția", "Cât durează și cine o dă. La produsele folosite, legea permite ca vânzătorul și cumpărătorul să convină o garanție mai scurtă decât cei 2 ani obișnuiți, dar nu sub un an."],
  ["Returul", "La cumpărăturile online ai, de regulă, 14 zile să te răzgândești. Unele magazine dau mai mult."],
  ["Bateria", "La telefoane, laptopuri și ceasuri, caută sănătatea bateriei sau pragul sub care magazinul o înlocuiește."],
  ["Ce e în cutie", "Încărcătorul, cablul și celelalte accesorii pot lipsi sau pot fi compatibile, nu originale."],
];

export function ConditionGuide() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <header>
        <h1 className="text-[28px] font-medium leading-tight tracking-[-0.03em] text-ink sm:text-4xl">Nou, resigilat sau recondiționat</h1>
        <p className="mt-3 text-[15px] leading-6 text-ink-2">
          Un produs folosit costă mai puțin fiindcă e folosit, nu fiindcă e redus. De aceea îl marcăm peste tot, iar eticheta
          „cel mai mic preț” o primesc doar produsele noi.
        </p>
      </header>
      <Section title="Ce înseamnă fiecare">
        <Terms items={CONDITIONS} />
      </Section>
      <Section title="Stările de la Flip">
        <p className="mb-4 text-[15px] leading-6 text-ink-2">
          Flip vinde același dispozitiv în mai multe stări. Diferența e doar la aspect: magazinul spune că toate funcționează la
          fel. Fiecare stare are prețul ei, așa că o alegi pe cea pe care o urmărești.
        </p>
        <Terms items={GRADES} />
      </Section>
      <Section title="Ce să verifici înainte să cumperi">
        <Terms items={CHECKS} />
        <p className="mt-4 text-[13px] text-ink-2">Condițiile exacte sunt cele de pe pagina magazinului. Aici nu dăm sfaturi juridice.</p>
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-[20px] border border-line bg-surface p-5 sm:p-6">
      <h2 className="mb-4 text-lg font-medium tracking-[-0.02em] text-ink">{title}</h2>
      {children}
    </section>
  );
}

function Terms({ items }: { items: [string, string][] }) {
  return (
    <dl className="flex flex-col gap-4">
      {items.map(([term, text]) => (
        <div key={term} className="grid gap-x-6 gap-y-1 sm:grid-cols-[9rem_1fr]">
          <dt className="text-[15px] font-medium text-ink">{term}</dt>
          <dd className="text-[15px] leading-6 text-ink-2">{text}</dd>
        </div>
      ))}
    </dl>
  );
}
