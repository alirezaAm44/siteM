import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@miandar/shared";
import { pubMessages } from "../../../lib/pub-i18n";
import {
  fetchPublic,
  settingText,
  type PublicSettings,
} from "../../../lib/server-api";
import ContactForm from "../../../components/site/ContactForm";

export const dynamic = "force-dynamic";

export default async function ContactPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const t = pubMessages(locale);

  const { data } = await fetchPublic<{ values: PublicSettings }>("/api/v1/public/settings");
  const settings = data?.values ?? null;
  const email = settingText(settings, "contactEmail");
  const phone = settingText(settings, "contactPhone");
  const address = settingText(settings, "address");

  return (
    <div className="page-wrap">
      <div className="page-head">
        <h1>{t.contactTitle}</h1>
      </div>
      {email || phone || address ? (
        <div className="contact-info card">
          {address ? <p>{address}</p> : null}
          {email ? (
            <p>
              <a href={`mailto:${email}`} dir="ltr">
                {email}
              </a>
            </p>
          ) : null}
          {phone ? <p dir="ltr">{phone}</p> : null}
        </div>
      ) : null}
      <ContactForm locale={locale} />
    </div>
  );
}
