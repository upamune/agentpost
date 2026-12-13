import type { Mailbox } from "./model";
import { demo as samples } from "./demo";
const cases = [
  ["demo", "Demo data"],
  ["worst", "Worst case"],
  ["empty", "Empty"],
  ["one", "One"],
  ["huge", "1,284 rows"],
];
const names = [
  "Aleksandra Wiśniewska-Kowalczyk",
  "👩🏽‍💻 Priya",
  "Christopher Alexander Montgomery III",
  "J",
  "Đặng Thị Ngọc Hân",
  "王秀英",
  "نور الهدى عبد الرحمن",
  "Seán O'Brien-Ó Súilleabháin",
  "  Sam   Lee ",
  "🦊 Fox",
  "Ólafur Darri Ólafsson",
  "dana",
  "Jo",
  "María José de la Cruz y Fernández",
  null,
  "Konstantin Oberhauser-Wettstein",
];
const subjects = [
  "Review — customer-feedback-from-enterprise-onboarding",
  "🦊 Q3 launch is live!",
  "   ",
  null,
  "Cập nhật tiến độ triển khai",
  "【重要】お支払い方法のご確認をお願いします",
  "تحديث الموعد — ٢٠٢٦",
  "<script>alert(1)</script> &amp; **bold**",
  "Line one\nLine two",
];
const from = "bartholomew.fitzgerald@northwind-industries-holdings.example.com";
const summary =
  "https://example.com/workspaces/acme/projects/q3-launch/docs/9f8e7d6c5b4a?tab=comments&filter=unresolved";
function worst(): Mailbox {
  const { mail, boxes } = samples();
  boxes[0].address = "customer-feedback-from-enterprise-onboarding-europe@example.com";
  boxes[1].address = "customer-feedback-from-enterprise-onboarding-asia@example.com";
  boxes[2].address = "a@b.test";
  boxes[3].address = "ops@sub.department.region.example.test";
  const files = [
    "Q3 Board Deck — FINAL (revised) v12 [approved by legal].pdf",
    "IMG_20250914_183022_HDR_portrait_edited_edited.HEIC",
    null,
  ];
  mail.forEach((item, i) => {
    item.name = names[i];
    item.from =
      i === 0
        ? from
        : i === 1
          ? "first.last+billing-notifications@example.com"
          : i === 14
            ? ""
            : item.from;
    item.subject = i < subjects.length ? subjects[i] : item.subject;
    if (i === 0) {
      item.files = files.map((filename, index) => ({ index, filename }));
      item.text =
        summary + "\n\n" + "Please check the attached document before our meeting. ".repeat(38);
    }
    if (i === 2) item.text = "";
    if (i === 3) item.text = " ";
    if (i === 6) item.text = "مرحبًا، هل يناسبك الموعد؟";
    if (i === 8) item.subject = "Re: Launch plan — ".repeat(56).slice(0, 998);
    if (i === 9 || i === 10) {
      item.status = i === 9 ? "pending" : "failed";
      item.text = undefined;
    }
  });
  const now = Date.now(),
    day = 86400000;
  [
    now + 3 * day,
    now,
    now - 12 * day,
    now - 330 * day,
    now - 1095 * day,
    0,
    Date.parse("2025-12-31T23:30:00-08:00"),
  ].forEach((date, i) => {
    mail[[0, 1, 11, 12, 13, 14, 15][i]].date = date;
  });
  for (const [i, status] of (
    ["pending", "sending", "accepted", "failed", "unknown"] as const
  ).entries()) {
    mail.push({
      ...mail[0],
      id: crypto.randomUUID(),
      folder: "Outbox",
      read: true,
      files: [],
      date: now - i * 60000,
      status,
      key: crypto.randomUUID(),
      name: "To: " + from,
      to: from,
      from: boxes[0].address,
    });
  }
  return { mail, boxes };
}
export function fixture(data: string) {
  if (data === "worst") return worst();
  const { mail, boxes } = samples();
  if (data === "empty") return { boxes, mail: [] };
  if (data === "one") return { boxes: boxes.slice(0, 1), mail: mail.slice(0, 1) };
  if (data === "huge")
    return {
      boxes,
      mail: Array.from({ length: 1284 }, (_, i) => ({
        ...mail[i % 16],
        read: false,
        id: String(i),
        date: Date.now() - i * 60000,
        subject: "Workspace event #" + (i + 1),
      })),
    };
  return { mail, boxes };
}

export function FixtureSwitch({ value }: { value: string }) {
  return (
    <nav
      aria-label="Preview data"
      className="fixed bottom-[3px] left-1/2 z-30 flex max-w-full -translate-x-1/2 overflow-x-auto rounded-xl bg-slate-200 p-[4px] text-[11px] leading-[16px] whitespace-nowrap shadow"
    >
      {cases.map(([id, text]) => (
        <a
          key={id}
          href={"?data=" + id}
          className="rounded-lg px-[6px] py-[7px] aria-current:bg-white sm:px-[12px]"
          aria-current={value === id ? "page" : undefined}
        >
          {text}
        </a>
      ))}
    </nav>
  );
}
