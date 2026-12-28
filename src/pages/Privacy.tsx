import { Link } from "react-router-dom";
import LegalPage, { ContactLink } from "../components/LegalPage";
import { MINIMUM_AGE, OPERATOR_NAME } from "../constants/legal";

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        BookChat is run by {OPERATOR_NAME}, an individual developer (“we”, “us”). This policy explains what personal data the site handles,
        who can see it, and what you can ask us to do with it.
      </p>

      <h2>1. The short version</h2>
      <ul>
        <li>What you post, your nickname and your user ID are public. Anyone can read them without signing in.</li>
        <li>Your email address and your Google display name are not shown to other users.</li>
        <li>BookChat has no ads and does not include Google Analytics or advertising trackers.</li>
        <li>There is no automatic deletion and no “delete my account” button. Contact us and we will handle it.</li>
      </ul>

      <h2>2. What we collect</h2>

      <h3>When you visit</h3>
      <ul>
        <li>
          <strong>A user ID.</strong> The site signs every visitor in as an anonymous guest and gives them a random ID, even if they never
          post.
        </li>
        <li>
          <strong>Online status.</strong> While a chat is open we record your user ID, whether you are a guest, when you joined and when
          you were last active. In the open chat on the book list, this record also holds your nickname and, if you signed in with
          Google, the address of your Google profile photo.
        </li>
        <li>
          <strong>Technical data.</strong> The providers in section 5 receive your IP address and browser details when your browser connects
          to them.
        </li>
      </ul>

      <h3>When you sign in with Google</h3>
      <ul>
        <li>Your email address, display name, profile photo address and the sign-in provider’s name. We never receive your password.</li>
        <li>The date your account was created, your nickname, your notification and auto-subscribe settings, and the books you subscribe to.</li>
        <li>
          If you were a guest and this is your first sign-in, your account keeps your guest user ID. Messages you posted as a guest then
          stay linked to your account.
        </li>
      </ul>

      <h3>When you use BookChat</h3>
      <ul>
        <li>Chat messages, discussion questions and books you register, with your user ID, your name on the site and the time.</li>
        <li>Your ratings, with your user ID, nickname and the time.</li>
        <li>For each book you join: whether you subscribe, when you joined and when you last opened it or changed your subscription.</li>
        <li>Notifications sent to you: the book, the sender’s nickname and user ID, the message text, and whether you have read it.</li>
        <li>What you type in the search boxes. We do not save it ourselves, but it is sent to the providers in section 5.</li>
      </ul>
      <p>
        Auto-subscribe and notifications are on when your account is created. With auto-subscribe on, opening a book’s chat for the first
        time subscribes you to it. You can turn it off on any book’s page, and turn notifications off in the bell menu.
      </p>

      <h2>3. Why we use it</h2>
      <ul>
        <li>To run the site: accounts, chats, questions, ratings, search, subscriptions, notifications and online counts.</li>
        <li>
          To keep it safe: stopping bots and abuse, enforcing the <Link to="/terms">Terms of Service</Link>, and fixing errors.
        </li>
        <li>To answer you when you contact us.</li>
      </ul>

      <h2>4. Who can see it</h2>

      <h3>Everyone, including people who are not signed in</h3>
      <ul>
        <li>Chat messages, questions and registered books, with the poster’s user ID, name on the site and the time.</li>
        <li>Your nickname, the user ID it belongs to, and when it was set.</li>
        <li>
          Your online status record, including your profile photo address in the open chat. The site only displays the number of people
          online, but others can read the record itself.
        </li>
        <li>
          Average ratings and the number of ratings, members and subscribers. If a book has very few ratings, the average may reveal yours.
        </li>
      </ul>
      <p>
        The same user ID appears on everything you post, so others can link your posts together. Search engines and others may copy public
        content.
      </p>

      <h3>Only you and us</h3>
      <ul>
        <li>Your email address, Google display name, settings, list of subscribed books, notifications and individual ratings.</li>
      </ul>
      <p>We may also disclose data when the law requires it.</p>

      <h2>5. Services we rely on</h2>
      <ul>
        <li>
          <strong>Google Firebase and Google Cloud</strong> host the site, handle sign-in, store the data in section 2 and run our server
          code. See <a href="https://firebase.google.com/support/privacy">Privacy and Security in Firebase</a>.
        </li>
        <li>
          <strong>Google reCAPTCHA</strong>, through Firebase App Check, checks that requests come from a real browser on our site. It
          runs on every page, analyzes your browser and activity on the site, and may set a cookie. It is used for security, fraud and
          abuse prevention.
        </li>
        <li>
          <strong>Algolia</strong> runs the book search. Your browser sends it what you type in the search box on the book list, as you
          type, along with your IP address. It also holds a copy of each book’s entry: title, author, who registered it (nickname and user
          ID), the ratings summary and the text of the latest chat message. See{" "}
          <a href="https://www.algolia.com/policies/privacy">Algolia’s privacy policy</a>.
        </li>
        <li>
          <strong>Google Books</strong> receives the search text when you look up a book to register. Our server sends it, without your
          name, user ID or IP address.
        </li>
        <li>
          <strong>Cover image hosts</strong>, such as Google Books and Open Library, receive your IP address and browser details when your
          browser loads a cover from them.
        </li>
      </ul>

      <h2>6. Where data is stored</h2>
      <p>
        Our databases and server code run on Google servers in the United States, and Firebase processes sign-in data there too. The other
        services in section 5 may process data in other countries. If you use BookChat from outside the United States, your data is
        transferred there.
      </p>

      <h2>7. How long we keep it</h2>
      <ul>
        <li>
          <strong>Online status</strong> is removed when you leave the chat or disconnect. If that fails, the record can remain, but we stop
          counting you as online after 15 minutes without activity.
        </li>
        <li>
          <strong>Everything else</strong>, including old open chats, guest IDs and notifications, has no automatic deletion date. We keep it
          until you or we delete it.
        </li>
        <li>
          <strong>Providers</strong> keep their own logs and copies for periods they set. The Firebase page linked above lists them for
          Firebase.
        </li>
      </ul>

      <h2>8. Your choices and rights</h2>
      <ul>
        <li>You can delete your own questions on the site.</li>
        <li>
          For anything else, contact us. You can ask to see, correct or delete your data, to receive a copy, or to stop or limit how we use
          it. This includes deleting messages or your whole account.
        </li>
        <li>
          So that we do not act on someone else’s request, we may ask you to write from your account’s email address or confirm details of
          the account.
        </li>
        <li>
          When we delete a message, we also remove the copies on the book’s entry, in search and in notifications. We cannot remove
          copies that other people made.
        </li>
        <li>We will respond within the time the law requires. If we cannot do what you ask, we will tell you why.</li>
        <li>
          You can also complain to the data protection authority where you live. In South Korea, you can contact the{" "}
          <a href="https://privacy.kisa.or.kr">Personal Information Infringement Report Center</a> (dial 118).
        </li>
      </ul>

      <h2>9. Cookies and browser storage</h2>
      <p>
        BookChat’s own code does not set cookies. Firebase and Algolia keep data in your browser’s storage (IndexedDB and local storage):
        your sign-in state, security tokens, connection details and recent search results. reCAPTCHA may set its own cookie. You can clear
        all of this in your browser settings. Doing so signs you out, and if you were a guest you will get a new user ID.
      </p>

      <h2>10. Security</h2>
      <p>
        Database rules limit private data to the account it belongs to, and posts can only be written through our server code. No online
        service is completely secure, so please do not post anything in a chat that you need to keep private.
      </p>

      <h2>11. Children</h2>
      <p>
        BookChat is not for children under {MINIMUM_AGE}. If you believe a child under that age has given us personal data, contact us and
        we will delete it.
      </p>

      <h2>12. Changes to this policy</h2>
      <p>
        If we change how we handle data, we will update this page and its effective date. We will post a notice on the site before any
        important change takes effect.
      </p>

      <h2>13. Contact</h2>
      <p>
        {OPERATOR_NAME} handles privacy questions and requests: <ContactLink />
      </p>
    </LegalPage>
  );
}
