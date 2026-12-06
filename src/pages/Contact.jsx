import styles from '../styles/Form.module.css';

export default function Contact() {
  return (
    <section className={styles.page}>
      <h4>Please email any suggestions or issues with the website to this email</h4>
      <p>
        <a href="mailto:farmingcalculatorswg@gmail.com">farmingcalculatorswg@gmail.com</a>
      </p>
    </section>
  );
}
