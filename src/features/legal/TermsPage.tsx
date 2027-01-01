import { Link } from 'react-router-dom';
import { legal } from '@/config/legal';
import LegalPage, { Clause, Detail, Points, PrivacyEmail } from './LegalPage';

/** Keep this true to what the app does. */
export default function TermsPage() {
  return (
    <LegalPage title="Terms" intro="The rules for using Glamora, for customers and for salons.">
      <Clause title="What Glamora does">
        <p>
          Glamora is run by <Detail value={legal.companyName} name="company name" />. It helps you find a salon and book a visit.
          The visit itself is an agreement between you and the salon. The salon is responsible for its service.
        </p>
      </Clause>

      <Clause title="Your account">
        <Points>
          <li>You are at least 16 years old.</li>
          <li>You give your real name and contact details. If they change, tell us.</li>
          <li>You keep your password to yourself. If you think someone else knows it, change it.</li>
        </Points>
      </Clause>

      <Clause title="Booking a visit">
        <Points>
          <li>Your visit is booked when its status is "Confirmed". Some salons confirm each request themselves. If they don't answer in time, the request ends.</li>
          <li>You pay the salon, at the price shown when you booked. Glamora takes no payment and charges you nothing.</li>
          <li>Each salon decides until when you can cancel or move a visit online. You see this before you book. After that time, call the salon.</li>
          <li>Please come on time, or cancel so someone else can have the time. The salon can record that you did not come.</li>
          <li>If a salon has to cancel or change something, it tells you through Glamora or calls you.</li>
        </Points>
      </Clause>

      <Clause title="If something goes wrong">
        <Points>
          <li>You can report a problem from the time of your visit until 14 days after it. Open the appointment in your account to do so.</li>
          <li>The salon has 3 days to answer. After that, or once it has answered, Glamora looks into it. We can ask both of you for more.</li>
          <li>We decide on what both sides tell us, and give you both the outcome and the reason.</li>
          <li>We can't give you money back, because you paid the salon. If you should get some back, it comes from the salon.</li>
          <li>Tell the truth, and only add photos of your own visit. This doesn't take away any right the law gives you.</li>
        </Points>
      </Clause>

      <Clause title="Reviews">
        <p>
          You can review a visit after it took place. Write what you experienced yourself. Don't insult anyone, and don't share private details of others.
          We can hide a review that breaks these rules.
        </p>
      </Clause>

      <Clause title="For salons">
        <Points>
          <li>You may act for the salon, and what you tell us about it is correct.</li>
          <li>We check each salon before customers can find it. We can ask for changes, say no, or suspend a salon, and we give the reason.</li>
          <li>Keep your services, prices and opening hours up to date, and keep the bookings you confirmed. If you can't, tell the customer as early as you can.</li>
          <li>Answer complaints within 3 days. If you don't, we decide without your side. Don't treat a customer worse because they complained.</li>
          <li>Use customers' details only for their visits. Don't pass them on, and don't send advertising unless the customer agreed to it.</li>
          <li>Only give your team the access they need, and take it away when someone leaves.</li>
          <li>Glamora is free for salons at the moment. If that changes, we tell you before you have to pay anything.</li>
        </Points>
      </Clause>

      <Clause title="When we block an account">
        <p>
          We can block an account that breaks these terms or harms others, and cancel its upcoming visits. We tell you by email.
          If you think we are wrong, write to <PrivacyEmail />, and we look at it again.
        </p>
      </Clause>

      <Clause title="What we are responsible for">
        <p>We run Glamora with care, but we can't promise that it always works without a break. <Detail value="" name="lawyer: limits of liability" /></p>
      </Clause>

      <Clause title="Law">
        <p>The law of Sri Lanka applies. <Detail value="" name="lawyer: which courts" /></p>
      </Clause>

      <Clause title="Your data">
        <p>Our <Link to="/privacy" className="link-underline font-medium">privacy notice</Link> says what we do with it.</p>
      </Clause>

      <Clause title="Changes to these terms">
        <p>When we change these terms, we put the new text here with a new date at the top. Visits you already booked stay as they are.</p>
      </Clause>
    </LegalPage>
  );
}
