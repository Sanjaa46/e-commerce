import { getTranslations } from "next-intl/server";
import { ChatButton } from "@/components/voicollo/ChatButton";
import type { OrderDetail } from "@/lib/account/orders";
import type { Locale } from "@/lib/i18n/config";
import { formatDate, formatDateTime, formatMnt, formatPhone } from "@/lib/i18n/format";

export async function OrderStatusBadge({ status }: { status: string }) {
  const t = await getTranslations("order.status");
  return (
    <span className="status-badge" data-status={status}>
      {t(status)}
    </span>
  );
}

/**
 * One order as the customer sees it: progress, lines at the price they were bought
 * at, delivery and tracking, payment, totals, and «Захиалгын талаар асуух».
 */
export async function OrderView({ detail, locale }: { detail: OrderDetail; locale: Locale }) {
  const t = await getTranslations("order");
  const { order, lines, events, payments, area } = detail;
  const payment = payments.at(-1) ?? null;
  const address = order.deliveryAddress;
  return (
    <div className="order-view">
      <p className="order-meta">
        <OrderStatusBadge status={order.status} />
        <span>{t("placedOn", { date: formatDateTime(order.placedAt) })}</span>
      </p>

      <section className="order-block" aria-labelledby="order-progress">
        <h2 id="order-progress" className="t-h3 order-block-title">
          {t("progress")}
        </h2>
        <ol className="timeline">
          {events.map((e) => (
            <li key={e.id} data-status={e.status}>
              <p className="timeline-head">
                <span className="timeline-status">{t(`event.${e.status}`)}</span>
                <time className="t-small lab-muted" dateTime={e.at.toISOString()}>
                  {formatDateTime(e.at)}
                </time>
              </p>
              {(locale === "en" ? e.noteEn : e.noteMn) ? (
                <p className="timeline-note">{locale === "en" ? e.noteEn : e.noteMn}</p>
              ) : null}
            </li>
          ))}
        </ol>
      </section>

      <section className="order-block" aria-labelledby="order-items">
        <h2 id="order-items" className="t-h3 order-block-title">
          {t("items")}
        </h2>
        <ul className="order-lines">
          {lines.map((line) => (
            <li key={line.id} className="order-line">
              <div>
                <p className="order-line-name">{locale === "en" ? line.nameEn : line.nameMn}</p>
                <p className="t-small lab-muted">
                  {[locale === "en" ? line.optionsEn : line.optionsMn, t("qty", { qty: line.qty })]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <p className="order-line-price">{formatMnt(line.unitPrice * line.qty)}</p>
            </li>
          ))}
        </ul>
        <dl className="order-totals">
          <div>
            <dt>{t("subtotal")}</dt>
            <dd>{formatMnt(order.subtotal)}</dd>
          </div>
          {order.discount > 0 ? (
            <div>
              <dt>
                {t("discount")}
                {order.promoCode ? <span className="t-code"> {order.promoCode}</span> : null}
              </dt>
              <dd>−{formatMnt(order.discount)}</dd>
            </div>
          ) : null}
          <div>
            <dt>{t("deliveryFee")}</dt>
            <dd>{order.deliveryFee === 0 ? t("free") : formatMnt(order.deliveryFee)}</dd>
          </div>
          <div className="order-total">
            <dt>{t("total")}</dt>
            <dd>{formatMnt(order.total)}</dd>
          </div>
        </dl>
      </section>

      <div className="order-columns">
        <section className="order-block" aria-labelledby="order-delivery">
          <h2 id="order-delivery" className="t-h3 order-block-title">
            {t("delivery")}
          </h2>
          <p>
            {order.deliveryType === "pickup" ? t("pickup") : t("courier")}
            {area ? ` · ${locale === "en" ? area.nameEn : area.name}` : null}
          </p>
          {address ? (
            <p className="t-small">
              {[address.khoroo ? t("khoroo", { khoroo: address.khoroo }) : null, address.building, address.door]
                .filter(Boolean)
                .join(", ")}
              {address.note ? (
                <>
                  <br />
                  <span className="lab-muted">{address.note}</span>
                </>
              ) : null}
            </p>
          ) : null}
          {order.tracking?.eta ? (
            <p className="t-small">
              {t("eta", { date: formatDate(`${order.tracking.eta}T12:00:00+08:00`) })}
              {order.tracking.delayed ? <span className="status-note"> · {t("delayed")}</span> : null}
            </p>
          ) : null}
          {order.tracking?.courierPhone ? (
            <p className="t-small">{t("courierPhone", { phone: formatPhone(order.tracking.courierPhone) })}</p>
          ) : null}
        </section>

        <section className="order-block" aria-labelledby="order-payment">
          <h2 id="order-payment" className="t-h3 order-block-title">
            {t("payment")}
          </h2>
          <p>
            {t(`method.${order.paymentMethod}`)}
            {payment?.cardLast4 ? <span className="t-code"> •••• {payment.cardLast4}</span> : null}
          </p>
          {payment ? <p className="t-small">{t(`paymentStatus.${payment.status}`)}</p> : null}
          {order.status === "awaiting_payment" && order.paymentDeadline ? (
            <p className="t-small">{t("payBy", { date: formatDateTime(order.paymentDeadline) })}</p>
          ) : null}
        </section>
      </div>

      <div className="order-help">
        <ChatButton label={t("ask")} />
      </div>
    </div>
  );
}
