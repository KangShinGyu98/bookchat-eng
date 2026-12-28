import { useEffect, type ReactNode } from "react";
import { CONTACT_EMAIL, EFFECTIVE_DATE } from "../constants/legal";
import Header from "./Header";
import Footer from "./Footer";
import "./LegalPage.css";

interface LegalPageProps {
  title: string;
  children: ReactNode;
}

export default function LegalPage({ title, children }: LegalPageProps) {
  // The footer link is at the bottom of the page and the router keeps the scroll position
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="legal-page">
      <Header />
      <main className="main-container">
        <article className="legal-document">
          <h1>{title}</h1>
          <p className="legal-effective-date">Effective date: {EFFECTIVE_DATE}</p>
          {children}
        </article>
      </main>
      <Footer />
    </div>
  );
}

export function ContactLink() {
  return <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;
}
