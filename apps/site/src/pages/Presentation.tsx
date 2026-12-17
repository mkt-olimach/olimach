import { resolvePortfolioTexts, youtubeEmbedUrl } from "@olimach/schemas";
import { BrandLogo, YoutubePlayer, buttonClasses, cn } from "@olimach/ui";
import { ArrowUpRight, Mail, MapPin, MessageCircle, Phone, Printer } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useMemo, useState } from "react";
import type { SiteCourse } from "../content/courses";
import { useCatalog } from "../lib/catalog";
import { useCompany, useWhatsapp } from "../lib/company";
import { usePortfolio } from "../lib/portfolio";
import { courseFacts, groupCourses } from "../lib/presentation";

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const PAGE_LINK = `${window.location.origin}/apresentacao?origem=apresentacao`;

/** Espera as imagens dos cursos antes de abrir a impressao, para nenhuma sair em branco (no maximo 8 s). */
async function printPage() {
  const pending = [...document.querySelectorAll<HTMLImageElement>("img[data-course-image]")].filter((img) => !img.complete);
  if (pending.length > 0) {
    const loaded = Promise.all(pending.map((img) => img.decode().catch(() => undefined)));
    await Promise.race([loaded, new Promise((resolve) => setTimeout(resolve, 8000))]);
  }
  window.print();
}

/** Usa a imagem do portfolio, nunca a capa: as capas sao artes de divulgacao ao aluno, algumas com preco. */
function CourseItem({ course, groupHasImages }: { course: SiteCourse; groupHasImages: boolean }) {
  const wa = useWhatsapp();
  const facts = courseFacts(course);
  const [imageFailed, setImageFailed] = useState(false);
  const image = imageFailed ? null : course.portfolioUrl;
  return (
    <li
      className={cn(
        "break-inside-avoid overflow-hidden rounded-[15px] border border-line bg-surface p-5 print:rounded-none print:border-x-0 print:border-t-0 print:px-0 print:py-2",
        // Ao lado de um com imagem, o cartao sem imagem nao estica (viraria uma caixa vazia).
        groupHasImages && !image && "self-start",
      )}
    >
      {image && (
        // Sem lazy: imagem fora da tela sairia em branco ao imprimir pelo menu do navegador.
        <img
          src={image}
          alt=""
          data-course-image
          decoding="async"
          onError={() => setImageFailed(true)}
          className="-mx-5 -mt-5 mb-4 aspect-video w-[calc(100%+2.5rem)] max-w-none bg-canvas object-cover print:mx-0 print:mb-2 print:mt-0 print:w-full print:rounded-[2mm]"
        />
      )}
      <h3 className="text-base leading-snug text-navy-900 print:text-[10pt]">{course.name}</h3>
      {facts.length > 0 && <p className="mt-1 text-xs font-semibold text-orange-600 print:mt-0.5 print:text-[8.5pt]">{facts.join(" · ")}</p>}
      {course.summary && <p className="mt-1.5 text-xs text-muted print:mt-0.5 print:text-[8.5pt] print:leading-snug print:text-ink">{course.summary}</p>}
      {wa.available && (
        <a
          href={wa.link(wa.courseMessage(course.name))}
          data-course={course.slug}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Consultar turmas de ${course.name} pelo WhatsApp`}
          className="mt-2 inline-flex items-center gap-1 py-1 text-xs font-bold text-navy-700 hover:underline print:hidden"
        >
          Consultar turmas <ArrowUpRight size={15} aria-hidden />
        </a>
      )}
    </li>
  );
}

/** Material comercial para visitas a empresas: funciona por link e impresso em A4. Fora do menu do site. */
export function Presentation() {
  const company = useCompany();
  const wa = useWhatsapp();
  const { courses, loading } = useCatalog();
  const { ready, texts: savedTexts, video } = usePortfolio();
  const texts = resolvePortfolioTexts(savedTexts, company);
  const groups = useMemo(() => groupCourses(courses), [courses]);
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    QRCode.toDataURL(PAGE_LINK, { margin: 0, width: 400, color: { dark: "#0b1f4d" } }).then(setQr, () => setQr(null));
  }, []);

  // O titulo vira o nome sugerido do PDF.
  useEffect(() => {
    const previous = document.title;
    document.title = `${company.name} | Apresentação comercial`;
    return () => {
      document.title = previous;
    };
  }, [company.name]);

  const whatsappMessage = `Olá! Vi a apresentação da ${company.name} e gostaria de falar sobre treinamentos para a minha empresa.`;

  return (
    <div className="print:text-[9.5pt]">
      <style>{"@page { size: A4; margin: 13mm 14mm; } @media print { html, body { background: #fff; } }"}</style>

      <section className="relative isolate overflow-hidden bg-navy-900 print:overflow-visible print:bg-transparent">
        {/* scale: o arquivo tem uma moldura clara nas bordas, visivel em telas largas. */}
        <img src="/assets/images/hero-offshore.webp" alt="" className="absolute inset-0 -z-20 h-full origin-[30%_center] scale-[1.08] w-full object-cover object-[64%_center] print:hidden" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-navy-900/95 via-navy-900/85 to-navy-900/50 print:hidden" aria-hidden />
        <div className="mx-auto grid max-w-[1100px] items-center gap-10 px-5 py-14 md:grid-cols-2 md:px-10 md:py-20 print:block print:max-w-none print:border-b-2 print:border-orange-500 print:p-0 print:pb-4">
          <div className={ready ? "min-w-0" : "invisible"}>
            <BrandLogo src={company.logoUrl ?? undefined} name={company.name} className="mb-3 hidden h-20 w-auto print:block" />
            <p className="text-xs font-bold text-white/80 print:hidden">{company.name}</p>
            <h1 className="mt-3 max-w-2xl text-3xl leading-tight !text-white lg:text-5xl print:mt-1 print:max-w-none print:text-[20pt] print:!text-navy-900">
              {texts.hero_title}
            </h1>
            <p className="mt-4 max-w-xl whitespace-pre-line text-white/85 print:mt-2 print:max-w-none print:text-ink">
              {texts.hero_text}
            </p>
            <div className="mt-7 flex flex-wrap gap-3 print:hidden">
              {wa.available && (
                <a href={wa.link(whatsappMessage)} target="_blank" rel="noopener noreferrer" className={buttonClasses("accent", "landing")}>
                  <MessageCircle size={17} aria-hidden /> Falar no WhatsApp
                </a>
              )}
              <button type="button" onClick={() => void printPage()} disabled={loading || !ready} className={buttonClasses("secondary", "landing")}>
                <Printer size={17} aria-hidden /> Imprimir ou salvar PDF
              </button>
            </div>
          </div>
          {video && (
            <div className="print:hidden">
              <YoutubePlayer
                src={youtubeEmbedUrl(video, { allowAutoplay: !reducedMotion })}
                soundSrc={video.autoplay && video.sound && !reducedMotion ? youtubeEmbedUrl(video, { withSound: true }) : undefined}
                title={video.title || `Vídeo de apresentação da ${company.name}`}
                repeat={video.loop ? { videoId: video.youtube_id, start: video.start_seconds, end: video.end_seconds } : undefined}
              />
            </div>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-[1100px] px-5 pb-14 md:px-10 print:p-0">
        <section className={cn("grid gap-6 break-words py-10 md:grid-cols-2 md:gap-10 print:grid-cols-2 print:gap-6 print:py-4", !ready && "invisible")}>
          <div>
            <h2 className="text-2xl text-navy-900 print:text-[13pt]">{texts.about_title}</h2>
            <p className="mt-3 whitespace-pre-line text-sm text-muted print:mt-1 print:text-[9pt] print:text-ink">
              {texts.about_text}
            </p>
          </div>
          <div>
            <h2 className="text-2xl text-navy-900 print:text-[13pt]">{texts.certificate_title}</h2>
            <p className="mt-3 whitespace-pre-line text-sm text-muted print:mt-1 print:text-[9pt] print:text-ink">
              {texts.certificate_text}
            </p>
          </div>
        </section>

        {loading && <p className="py-10 text-muted">Carregando treinamentos...</p>}
        {groups.map((group) => (
          <section key={group.category} className="pb-10 print:pb-4" aria-labelledby={`grupo-${group.category}`}>
            <div className="break-after-avoid">
              <h2 id={`grupo-${group.category}`} className="text-2xl text-navy-900 print:text-[13pt]">
                {group.title}
              </h2>
              {group.note && <p className="mt-1 text-sm text-muted print:text-[8.5pt]">{group.note}</p>}
            </div>
            <ul className="mt-4 grid gap-3 md:grid-cols-2 print:mt-1 print:grid-cols-2 print:gap-x-6 print:gap-y-0">
              {group.courses.map((course) => (
                <CourseItem key={course.slug} course={course} groupHasImages={group.courses.some((c) => c.portfolioUrl)} />
              ))}
            </ul>
          </section>
        ))}

        <section className="flex break-inside-avoid flex-col gap-6 rounded-[18px] bg-canvas p-6 sm:flex-row sm:items-center sm:justify-between md:p-8 print:flex-row print:items-center print:justify-between print:rounded-none print:border-t-2 print:border-orange-500 print:bg-transparent print:px-0 print:py-4">
          <div className="min-w-0">
            <h2 className="text-2xl text-navy-900 print:text-[13pt]">Vamos montar a turma da sua empresa?</h2>
            <p className="mt-2 text-sm text-muted print:mt-1 print:text-[9pt] print:text-ink">Fale com a gente para combinar cursos, datas e valores.</p>
            <ul className="mt-4 space-y-2 text-sm text-ink print:mt-2 print:space-y-1 print:text-[9pt]">
              {wa.available && (
                <li className="flex items-center gap-2 font-bold">
                  <MessageCircle size={16} className="shrink-0" aria-hidden />
                  <a href={wa.link(whatsappMessage)} target="_blank" rel="noopener noreferrer" className="hover:underline">
                    WhatsApp {company.whatsapp}
                  </a>
                </li>
              )}
              {company.phone && company.phone !== company.whatsapp && (
                <li className="flex items-center gap-2">
                  <Phone size={16} className="shrink-0" aria-hidden /> {company.phone}
                </li>
              )}
              {company.email && (
                <li className="flex items-center gap-2">
                  <Mail size={16} className="shrink-0" aria-hidden /> {company.email}
                </li>
              )}
              {company.fullAddress && (
                <li className="flex items-start gap-2">
                  <MapPin size={16} className="mt-0.5 shrink-0" aria-hidden /> {company.fullAddress}
                </li>
              )}
            </ul>
            {company.legalName && (
              <p className="mt-4 text-xs text-muted print:mt-2 print:text-[8pt]">
                {company.legalName}
                {company.cnpj && `, CNPJ ${company.cnpj}`}
              </p>
            )}
          </div>
          {qr && (
            <figure className="shrink-0 text-center">
              <img src={qr} alt="QR code desta apresentação" className="mx-auto h-32 w-32 rounded-lg bg-white p-2 print:h-[28mm] print:w-[28mm] print:rounded-none print:p-0" />
              <figcaption className="mt-2 text-xs text-muted print:text-[8pt]">Abra no celular</figcaption>
            </figure>
          )}
        </section>
      </div>
    </div>
  );
}
