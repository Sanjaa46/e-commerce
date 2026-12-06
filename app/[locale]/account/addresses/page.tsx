import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AuthField, AuthForm, SelectField, SubmitButton } from "@/components/forms/AuthForm";
import { Stitch } from "@/components/ornaments/Stitch";
import { customerAddresses, deliveryAreaOptions, MAX_ADDRESSES } from "@/lib/account/addresses";
import { requireCustomer } from "@/lib/account/guard";
import { authErrorMessages } from "@/lib/auth/messages";
import { errorsFromParams } from "@/lib/http/form";
import { toLocale } from "@/lib/i18n/config";
import { localeHref } from "@/lib/i18n/href";
import { NOINDEX } from "@/lib/seo";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "account.addresses" });
  return { title: t("title"), other: NOINDEX };
}

/** /account/addresses — the address book checkout offers (docs/04 §5). */
export default async function AddressesPage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const customer = await requireCustomer("/account/addresses");
  const query = await searchParams;
  const t = await getTranslations("account.addresses");
  const [list, areas] = await Promise.all([customerAddresses(customer.id), deliveryAreaOptions()]);
  const editId = typeof query.edit === "string" ? Number(query.edit) : NaN;
  const editing = list.find((a) => a.id === editId) ?? null;
  const canAdd = list.length < MAX_ADDRESSES;
  const areaName = (a: { areaName: string; areaNameEn: string }) => (locale === "en" ? a.areaNameEn : a.areaName);
  return (
    <>
      <header className="account-head">
        <h1 className="t-h1">{t("title")}</h1>
        <Stitch />
      </header>
      {query.saved === "1" ? (
        <p className="notice" role="status">
          {t("saved")}
        </p>
      ) : null}

      {list.length === 0 ? (
        <p>{t("empty")}</p>
      ) : (
        <ul className="address-list">
          {list.map((a) => (
            <li key={a.id} className="address-card" data-default={a.isDefault ? "" : undefined}>
              <p className="address-title">
                <span>{a.label || t("untitled")}</span>
                {a.isDefault ? <span className="status-badge">{t("default")}</span> : null}
              </p>
              <p className="address-lines">
                {[areaName(a), a.khoroo ? t("khoroo", { khoroo: a.khoroo }) : null].filter(Boolean).join(", ")}
                <br />
                {[a.building, a.door].filter(Boolean).join(", ")}
                {a.note ? (
                  <>
                    <br />
                    <span className="lab-muted">{a.note}</span>
                  </>
                ) : null}
              </p>
              <div className="address-actions">
                <Link href={`${localeHref(`/account/addresses?edit=${a.id}`, locale)}#address-form`} className="link">
                  {t("edit")}
                </Link>
                {a.isDefault ? null : (
                  <form action="/api/account/addresses" method="post">
                    <input type="hidden" name="action" value="default" />
                    <input type="hidden" name="id" value={a.id} />
                    <button type="submit" className="btn btn-quiet btn-sm">
                      {t("makeDefault")}
                    </button>
                  </form>
                )}
                <form action="/api/account/addresses" method="post">
                  <input type="hidden" name="action" value="delete" />
                  <input type="hidden" name="id" value={a.id} />
                  <button type="submit" className="btn btn-quiet btn-sm">
                    {t("delete")}
                    <span className="visually-hidden">: {a.label || t("untitled")}</span>
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing || canAdd ? (
        <section className="account-card" id="address-form" aria-labelledby="address-form-title">
          <h2 id="address-form-title" className="t-h3">
            {editing ? t("editTitle") : t("add")}
          </h2>
          <AuthForm
            key={editing?.id ?? "new"}
            action="/api/account/addresses"
            className="auth-form"
            errors={errorsFromParams(query)}
            messages={await authErrorMessages(["building.too_short", "form.too_many"])}
          >
            {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
            <input type="hidden" name="action" value="save" />
            <AuthField name="label" label={t("label")} hint={t("labelHint")} defaultValue={editing?.label ?? ""} />
            <SelectField
              name="areaId"
              label={t("area")}
              defaultValue={editing?.areaId ?? areas[0]?.id}
              options={areas.map((a) => ({ value: a.id, label: locale === "en" ? a.nameEn : a.name }))}
              required
            />
            <AuthField name="khoroo" label={t("khorooLabel")} defaultValue={editing?.khoroo ?? ""} />
            <AuthField
              name="building"
              label={t("building")}
              hint={t("buildingHint")}
              autoComplete="street-address"
              defaultValue={editing?.building ?? ""}
              required
            />
            <AuthField name="door" label={t("door")} hint={t("doorHint")} defaultValue={editing?.door ?? ""} />
            <AuthField name="note" label={t("note")} hint={t("noteHint")} defaultValue={editing?.note ?? ""} />
            <label className="check">
              <input type="checkbox" name="isDefault" defaultChecked={editing?.isDefault ?? list.length === 0} />
              <span>{t("isDefault")}</span>
            </label>
            <SubmitButton>{t("save")}</SubmitButton>
          </AuthForm>
          {editing ? (
            <p className="auth-links">
              <Link href={localeHref("/account/addresses", locale)} className="link">
                {t("cancel")}
              </Link>
            </p>
          ) : null}
        </section>
      ) : (
        <p className="t-small lab-muted">{t("tooMany", { max: MAX_ADDRESSES })}</p>
      )}
    </>
  );
}
