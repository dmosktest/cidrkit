import { UI_MESSAGES } from "./i18n-messages";
import { localeRecord, type Locale } from "./site-config";

export type SeoFaq = { q: string; a: string };

export type SeoCopy = {
  title: string;
  description: string;
  heading: string;
  leadHtml: string;
  benefitsTitle: string;
  benefits: string[];
  howTitle: string;
  howSteps: string[];
  strongTitle: string;
  strongLead: string;
  strongTips: string[];
  usesTitle: string;
  uses: string[];
  faqTitle: string;
  faq: SeoFaq[];
  appName: string;
  tipsLabel: string;
};

type Facts = [string, string];

const FACTS_SEED: Record<Locale, Facts> = {
  ar: ["تُعامل شبكة /31 كوصلة نقطية بعنوانين قابلين للاستخدام.", "تمثل /32 عنوان IPv4 واحدًا."],
  bn: ["/31-কে দুই ব্যবহারযোগ্য ঠিকানার পয়েন্ট-টু-পয়েন্ট লিংক ধরা হয়।", "/32 একটি মাত্র IPv4 ঠিকানা বোঝায়।"],
  bg: ["/31 се третира като point-to-point мрежа с два използваеми адреса.", "/32 представлява един IPv4 адрес."],
  zh: ["/31 按点对点链路处理，两个地址均可用。", "/32 表示单个 IPv4 地址。"],
  hr: ["/31 se obrađuje kao point-to-point veza s dvije upotrebljive adrese.", "/32 predstavlja jednu IPv4 adresu."],
  cs: ["/31 se bere jako point-to-point spoj se dvěma použitelnými adresami.", "/32 představuje jedinou IPv4 adresu."],
  nl: ["/31 geldt als point-to-pointverbinding met twee bruikbare adressen.", "/32 staat voor één IPv4-adres."],
  en: ["/31 is treated as a point-to-point link with two usable addresses.", "/32 represents one IPv4 address."],
  et: ["/31 käsitletakse kahe kasutatava aadressiga punkt-punkt ühendusena.", "/32 tähistab üht IPv4-aadressi."],
  fi: ["/31 käsitellään kahden käyttökelpoisen osoitteen point-to-point-linkkinä.", "/32 tarkoittaa yhtä IPv4-osoitetta."],
  fr: ["/31 est traité comme un lien point à point avec deux adresses utilisables.", "/32 représente une seule adresse IPv4."],
  de: ["/31 gilt als Punkt-zu-Punkt-Verbindung mit zwei nutzbaren Adressen.", "/32 steht für eine einzelne IPv4-Adresse."],
  el: ["/31 θεωρείται σύνδεση σημείο-προς-σημείο με δύο χρήσιμες διευθύνσεις.", "Το /32 αντιπροσωπεύει μία διεύθυνση IPv4."],
  he: ["/31 מטופל כקישור נקודה־לנקודה עם שתי כתובות שמישות.", "/32 מייצג כתובת IPv4 אחת."],
  hi: ["/31 को दो उपयोगी पतों वाला पॉइंट-टू-पॉइंट लिंक माना जाता है।", "/32 एक IPv4 पता दर्शाता है।"],
  hu: ["/31 két használható címes pont-pont kapcsolatként kezelendő.", "/32 egyetlen IPv4-címet jelent."],
  id: ["/31 diperlakukan sebagai tautan titik-ke-titik dengan dua alamat yang dapat dipakai.", "/32 mewakili satu alamat IPv4."],
  it: ["/31 è trattata come collegamento punto-punto con due indirizzi utilizzabili.", "/32 rappresenta un singolo indirizzo IPv4."],
  ja: ["/31 は 2 個のアドレスを利用できるポイントツーポイント回線として扱います。", "/32 は 1 個の IPv4 アドレスを表します。"],
  jv: ["/31 dianggep pranala titik-menyang-titik kanthi rong alamat sing bisa dienggo.", "/32 nuduhake siji alamat IPv4."],
  ko: ["/31은 두 주소를 모두 쓰는 지점 간 링크로 처리합니다.", "/32는 IPv4 주소 하나를 뜻합니다."],
  mr: ["/31 ला दोन वापरण्यायोग्य पत्त्यांची पॉइंट-टू-पॉइंट लिंक मानले जाते.", "/32 एक IPv4 पत्ता दर्शवते."],
  no: ["/31 behandles som en punkt-til-punkt-forbindelse med to brukbare adresser.", "/32 representerer én IPv4-adresse."],
  fa: ["/31 به‌صورت پیوند نقطه‌به‌نقطه با دو آدرس قابل استفاده محاسبه می‌شود.", "/32 یک آدرس IPv4 را نشان می‌دهد."],
  pl: ["/31 jest traktowane jako łącze punkt-punkt z dwoma użytecznymi adresami.", "/32 oznacza jeden adres IPv4."],
  pt: ["/31 é tratada como ligação ponto a ponto com dois endereços utilizáveis.", "/32 representa um único endereço IPv4."],
  pa: ["/31 ਨੂੰ ਦੋ ਵਰਤੋਂਯੋਗ ਪਤਿਆਂ ਵਾਲੀ ਪੁਆਇੰਟ-ਟੂ-ਪੁਆਇੰਟ ਲਿੰਕ ਮੰਨਿਆ ਜਾਂਦਾ ਹੈ।", "/32 ਇੱਕ IPv4 ਪਤਾ ਦਰਸਾਉਂਦਾ ਹੈ।"],
  ro: ["/31 este tratat ca o legătură punct-la-punct cu două adrese utilizabile.", "/32 reprezintă o singură adresă IPv4."],
  ru: ["/31 считается point-to-point сетью с двумя доступными адресами.", "/32 представляет один IPv4-адрес."],
  es: ["/31 se trata como enlace punto a punto con dos direcciones utilizables.", "/32 representa una sola dirección IPv4."],
  sv: ["/31 behandlas som en punkt-till-punkt-länk med två användbara adresser.", "/32 representerar en enda IPv4-adress."],
  ta: ["/31 இரண்டு பயன்படுத்தக்கூடிய முகவரிகளுடன் point-to-point இணைப்பாகக் கருதப்படுகிறது.", "/32 ஒரு IPv4 முகவரியைக் குறிக்கிறது."],
  te: ["/31 రెండు ఉపయోగించగల చిరునామాలతో point-to-point లింక్‌గా పరిగణించబడుతుంది.", "/32 ఒక IPv4 చిరునామాను సూచిస్తుంది."],
  tr: ["/31, iki kullanılabilir adresli noktadan noktaya bağlantı olarak işlenir.", "/32 tek bir IPv4 adresini temsil eder."],
  uk: ["/31 вважається point-to-point мережею з двома доступними адресами.", "/32 представляє одну IPv4-адресу."],
  vi: ["/31 được xử lý như liên kết điểm-điểm với hai địa chỉ dùng được.", "/32 đại diện cho một địa chỉ IPv4."],
  tlh: ["/31 cha' Daq lo'laH ghajbogh point-to-point rarwI' 'oH.", "/32 wa' IPv4 Daq 'oS."],
};

const FACTS: Record<Locale, Facts> = localeRecord((locale) => FACTS_SEED[locale]);

function build(locale: Locale): SeoCopy {
  const u = UI_MESSAGES[locale];
  const f = FACTS[locale];
  const faqSmart =
    locale === "ru"
      ? "Smart Merge схлопывает вложенные блоки и сливает непрерывные диапазоны в минимальный список CIDR; режим Supernet может покрыть с лишними адресами."
      : "Smart Merge drops nested blocks and merges continuous ranges into a minimal CIDR list; Supernet may cover leftovers with wasted addresses counted.";
  const faqExclude =
    locale === "ru"
      ? "Вкладка Exclude считает A\\\\B: остаток сети A после вычитания одной или нескольких дыр B."
      : "Exclude computes A\\\\B: the remainder of network A after subtracting one or more hole networks B.";
  const faqAnalytics =
    locale === "ru"
      ? "Calc показывает класс RFC/special-use, двоичный вид IPv4, развёрнутый IPv6, PTR (.in-addr.arpa / .ip6.arpa) и при необходимости mapped IPv4 / EUI-64."
      : "Calc shows RFC/special-use class, IPv4 binary view, expanded IPv6, PTR (.in-addr.arpa / .ip6.arpa), and mapped IPv4 / EUI-64 when applicable.";
  const faqSplit6 =
    locale === "ru"
      ? "Split умеет IPv4 и IPv6: целевой префикс или степень двойки; при более чем 256 подсетях показываются первые 256 и сводка."
      : "Split works for IPv4 and IPv6 by target prefix or power-of-two count; above 256 subnets the first 256 plus a summary are shown.";
  const faqSnippets =
    locale === "ru"
      ? "После успешного расчёта доступны сниппеты Cisco ACL, MikroTik, iptables, Nginx и Terraform."
      : "After a successful result you can copy Cisco ACL, MikroTik, iptables, Nginx, and Terraform snippets.";
  return {
    title: `${u.heading} — cidrkit`,
    description: `${u.lead} Smart Merge · Exclude · IPv6 split · RFC class · PTR · snippets.`,
    heading: u.heading,
    leadHtml: `${u.lead} <code>/31</code>, <code>/32</code>, Smart Merge, Exclude, IPv6.`,
    benefitsTitle: u.heading,
    benefits: [
      `<strong>${u.tabCalc}.</strong> ${u.labelNetwork}, ${u.labelClass}, ${u.labelBinary}, ${u.labelPtr}.`,
      `<strong>${u.tabSplit}.</strong> IPv4 / IPv6 · ${u.splitSummary}.`,
      `<strong>${u.tabMerge}.</strong> ${u.mergeSmart} · ${u.mergeSupernet}.`,
      `<strong>${u.tabExclude}.</strong> ${u.excludeHint}.`,
      `<strong>${u.tabContains}.</strong> IP ∈ CIDR.`,
      `<strong>${u.tabFit}.</strong> ${u.fitHint}.`,
      `<strong>${u.snippetsLabel}.</strong> Cisco · MikroTik · iptables · Nginx · Terraform.`,
    ],
    howTitle: `${u.tabCalc} · ${u.tabMerge} · ${u.tabExclude}`,
    howSteps: [
      `${u.inputLabel}: <code>192.168.1.10/24</code> · <code>2001:db8::/64</code>.`,
      `${u.tabCalc}: ${u.labelClass}, ${u.labelBinary}, ${u.labelExpanded}, ${u.labelPtr}.`,
      `${u.tabMerge}: ${u.mergeSmart} / ${u.mergeSupernet}.`,
      `${u.tabExclude}: ${u.excludeOuterLabel} − ${u.excludeHolesLabel}.`,
      `${u.tabSplit}: IPv4 / IPv6 · ${u.targetPrefixLabel} / ${u.subnetCountLabel}.`,
    ],
    strongTitle: "IPv4 / IPv6",
    strongLead: `${f[0]} ${f[1]}`,
    strongTips: [f[0], f[1]],
    usesTitle: "",
    uses: [],
    faqTitle: u.heading,
    faq: [
      { q: "/31", a: f[0] },
      { q: "/32", a: f[1] },
      { q: "Smart Merge", a: faqSmart },
      { q: u.tabExclude, a: faqExclude },
      { q: u.labelClass, a: faqAnalytics },
      { q: u.tabSplit, a: faqSplit6 },
      { q: u.snippetsLabel, a: faqSnippets },
    ],
    appName: "cidrkit",
    tipsLabel: `${u.heading}:`,
  };
}

export const SEO_COPY: Record<Locale, SeoCopy> = localeRecord(build);
