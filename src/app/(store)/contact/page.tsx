import { AtSign, Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { storeInfo, telHref, whatsappHref } from "@/lib/store-info";

export const metadata: Metadata = { title: "Contact us" };

export default function ContactPage() {
  return (
    <div className="space-y-10">
      <header className="max-w-2xl">
        <p className="eyebrow text-mute">Contact us</p>
        <h1 className="display mt-3 text-5xl sm:text-6xl">We are here to help</h1>
        <p className="mt-4 text-lg text-mute">
          Questions about a product, your size, or an order? Call, message or visit us. Have your order number ready if
          your question is about an order.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card icon={<Phone className="size-5" />} title="Call us">
          <a href={telHref(storeInfo.phone)} className="text-lg font-semibold hover:underline">
            {storeInfo.phone}
          </a>
          <p className="text-sm text-mute">During opening hours.</p>
        </Card>
        <Card icon={<MessageCircle className="size-5" />} title="WhatsApp">
          <a href={whatsappHref(storeInfo.whatsapp)} className="text-lg font-semibold hover:underline" rel="noopener">
            {storeInfo.whatsapp}
          </a>
          <p className="text-sm text-mute">Send a message any time; we reply during opening hours.</p>
        </Card>
        <Card icon={<Mail className="size-5" />} title="Email">
          <a href={`mailto:${storeInfo.email}`} className="font-semibold break-all hover:underline">
            {storeInfo.email}
          </a>
          <p className="text-sm text-mute">We answer within one working day.</p>
        </Card>
        <Card icon={<MapPin className="size-5" />} title="Visit the store">
          <address className="not-italic">
            {storeInfo.address.map((line) => (
              <span key={line} className="block">
                {line}
              </span>
            ))}
          </address>
        </Card>
        <Card icon={<Clock className="size-5" />} title="Opening hours">
          <dl className="space-y-1 text-sm">
            {storeInfo.hours.map((row) => (
              <div key={row.days} className="flex justify-between gap-4">
                <dt className="text-mute">{row.days}</dt>
                <dd className="font-medium">{row.time}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card icon={<AtSign className="size-5" />} title="Instagram">
          <p className="text-lg font-semibold">{storeInfo.instagram}</p>
          <p className="text-sm text-mute">New arrivals and offers.</p>
        </Card>
      </div>

      <section className="rounded-3xl border border-line bg-chalk p-6 sm:p-8">
        <h2 className="text-xl font-semibold">About your order</h2>
        <ul className="mt-4 space-y-3 text-mute">
          <li>
            <strong className="text-ink">Cancelling:</strong> an order can be cancelled while it is Pending. Once it is
            Processing or later, contact us and we will help.
          </li>
          <li>
            <strong className="text-ink">Paying:</strong> by card when you order, or in cash when it is delivered.
          </li>
          <li>
            <strong className="text-ink">Delivery:</strong> to your door anywhere in Lebanon.
          </li>
        </ul>
      </section>
    </div>
  );
}

function Card({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-3xl border border-line bg-chalk p-6">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-lime" aria-hidden="true">
          {icon}
        </span>
        <h2 className="font-semibold">{title}</h2>
      </div>
      <div className="space-y-1">{children}</div>
    </section>
  );
}
