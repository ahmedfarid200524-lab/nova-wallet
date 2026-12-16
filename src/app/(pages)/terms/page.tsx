import type { Metadata } from "next";
import LegalPage from "@/_components/ui/LegalPage";

export const metadata: Metadata = { title: "Terms of Service | NOVA" };

export default function Terms() {
  return (
    <LegalPage
      title="Terms of Service"
      updated="16 December 2026"
      intro="These terms explain how you may use NOVA, a digital wallet for adding money, sending it to other people and withdrawing it to your bank. By creating an account you agree to them."
      sections={[
        {
          heading: "Your account",
          body: [
            "You must be at least 18 years old and provide accurate details when you register, including a mobile number and a valid national ID.",
            "Keep your password and verification codes private. You are responsible for activity that happens with your credentials, so tell us straight away if you think someone else has access.",
          ],
        },
        {
          heading: "Identity verification and limits",
          body: [
            "We verify your identity before you can send money or withdraw. Until you are verified you can add money and receive transfers only.",
            "Transaction and daily limits depend on your verification level. We show your current limits in the app and may change them to meet legal requirements or to protect your account.",
          ],
        },
        {
          heading: "Adding, sending and withdrawing money",
          body: [
            "Every transfer needs a one-time code sent to your phone. Check the recipient and amount before you confirm, because a confirmed transfer cannot be cancelled by you.",
            "If you sent money by mistake, or a transaction looks wrong, report it from the Help page. Eligible transfers can be reviewed and refunded within the period shown there. We can only reverse a transfer if the recipient still holds the funds.",
          ],
        },
        {
          heading: "Fees",
          body: ["We show any fee before you confirm a transaction. There is no charge for opening an account."],
        },
        {
          heading: "Prohibited use",
          body: [
            "You may not use NOVA for fraud, money laundering, to pay for anything illegal, or to move money on behalf of someone else without our agreement.",
            "We may suspend or close an account, and hold a transaction for review, if we suspect misuse or if the law requires it.",
          ],
        },
        {
          heading: "Our responsibility",
          body: [
            "We work to keep NOVA available and your balance accurate, and we keep a complete record of every transaction. We are not responsible for losses caused by events outside our control, or by you sharing your credentials.",
          ],
        },
        {
          heading: "Changes and contact",
          body: [
            "We may update these terms. If a change matters to you we will tell you in the app before it applies.",
            "Questions or complaints? Use the Help page in the app and our team will reply there.",
          ],
        },
      ]}
    />
  );
}
