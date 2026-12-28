import { Link } from "react-router-dom";
import LegalPage, { ContactLink } from "../components/LegalPage";
import { GOVERNING_LAW, MINIMUM_AGE, OPERATOR_NAME } from "../constants/legal";

export default function Terms() {
  return (
    <LegalPage title="Terms of Service">
      <p>
        BookChat is a free website for discussing books. It is run by {OPERATOR_NAME}, an individual developer (“we”, “us”). These terms are
        the agreement between you and us. By using BookChat you agree to them. If you do not agree, please do not use the site.
      </p>

      <h2>1. Who can use BookChat</h2>
      <p>
        You must be at least {MINIMUM_AGE} years old. If the law where you live sets a higher age for using a service like this without
        a parent’s consent, you must be that age or have that consent.
      </p>

      <h2>2. Guests and accounts</h2>
      <ul>
        <li>You can read BookChat and post in the daily open chat as a guest, under a name like “Anonymous#1a2b”.</li>
        <li>To register a book, post in a book’s chat, add a question, rate or subscribe, you need to sign in with Google.</li>
        <li>You choose a nickname once. The site has no way to change it later, so do not use your real name unless you want it shown.</li>
        <li>Do not use someone else’s Google account, or a nickname that pretends to be someone else.</li>
        <li>You are responsible for keeping your Google account secure. Tell us if you think someone else is using your BookChat account.</li>
      </ul>

      <h2>3. Privacy</h2>
      <p>
        The <Link to="/privacy">Privacy Policy</Link> explains what we store and who can see it. In short: chat messages, questions and
        nicknames are public, and anyone can read them without signing in.
      </p>

      <h2>4. What you post</h2>
      <ul>
        <li>You keep the rights to what you write. You are responsible for it and must have the right to post it.</li>
        <li>
          You let us store, copy, format and display what you post, free of charge and worldwide, but only to run BookChat. For example,
          the latest message in a book’s chat is copied to our search provider and into subscribers’ notifications.
        </li>
        <li>This permission ends when the content is deleted from BookChat, except for copies we must keep by law.</li>
        <li>
          You can delete your own questions on the site. There is no button to edit or delete a chat message, so contact us if you want one
          removed.
        </li>
      </ul>

      <h2>5. Rules</h2>
      <p>Do not use BookChat to:</p>
      <ul>
        <li>harass, threaten or defame people, or attack them for who they are;</li>
        <li>post someone’s personal information without their consent;</li>
        <li>post content that is illegal, sexually exploits minors, or encourages crime;</li>
        <li>infringe copyright or other rights, for example by sharing pirated books;</li>
        <li>post advertising or spam;</li>
        <li>impersonate other people, including us;</li>
        <li>break, overload or get around the security of the site, or collect other users’ data in bulk.</li>
      </ul>

      <h2>6. Moderation</h2>
      <p>
        We do not review posts before they appear and cannot promise to see everything. If you find something that breaks these terms or
        your rights, contact us and say where it is. We may remove content, or limit or close an account, when we reasonably believe
        these terms or the law have been broken. If you think we got it wrong, contact us and we will look again.
      </p>

      <h2>7. Automated and sample content</h2>
      <ul>
        <li>“BookBot” is not a person. It is a program that posts prewritten messages in the open chat every day.</li>
        <li>
          Some book pages were started with sample content that we wrote: messages under made-up names, discussion questions and starting
          ratings. These do not come from real readers.
        </li>
      </ul>

      <h2>8. Book information</h2>
      <p>
        Titles, authors and covers come from users and from outside sources such as Google Books and Open Library. They may contain
        mistakes, and they belong to their owners. Opinions in chats and ratings are those of the people who posted them.
      </p>

      <h2>9. Availability and changes to the site</h2>
      <p>
        BookChat may be interrupted for maintenance, failures or problems at the services it depends on. We may change or stop features.
        If we decide to close BookChat, we will try to post a notice on the site beforehand.
      </p>

      <h2>10. Leaving BookChat</h2>
      <p>
        You can stop using BookChat at any time. The site has no button to delete an account. To have your account and data deleted,
        contact us as described in the <Link to="/privacy">Privacy Policy</Link>.
      </p>

      <h2>11. Our responsibility to you</h2>
      <ul>
        <li>
          BookChat is free and provided “as is”. As far as the law allows, we do not promise that it will always be available or free of
          errors, or that what users post is accurate.
        </li>
        <li>
          As far as the law allows, we are not responsible for losses caused by what users post or do, by events outside our reasonable
          control, or by your own breach of these terms, or for losses that could not reasonably have been foreseen.
        </li>
        <li>
          Nothing in these terms limits liability that the law does not allow us to limit, such as for intentional wrongdoing or gross
          negligence, or takes away rights you have as a consumer.
        </li>
      </ul>

      <h2>12. Changes to these terms</h2>
      <p>
        We may update these terms. The new version will be posted on this page with a new effective date. If a change matters to your
        rights, we will post a notice on the site before it takes effect.
      </p>

      <h2>13. Governing law</h2>
      <p>
        These terms are governed by the laws of {GOVERNING_LAW}. If you are a consumer living elsewhere, you also keep the protection of
        the mandatory laws of your country, and any right they give you to go to court there.
      </p>

      <h2>14. Contact</h2>
      <p>
        Questions, reports and requests: {OPERATOR_NAME}, <ContactLink />
      </p>
    </LegalPage>
  );
}
