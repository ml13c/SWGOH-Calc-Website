import styles from './Home.module.css';

export default function Home() {
  return (
    <section className={styles.home}>
      <h5>How it works</h5>
      <p>
        Unit data is added when swgoh.gg updates the character database. Once a unit is added I update my
        spreadsheet with the character location(s), shards dropped for each node, and if available through
        shipments how many shards are available each day.
      </p>
      <div className={styles.steps}>
        <p>
          To use the calculator, pick a character or ship and enter its current star level. This will calculate how
          many shards are needed to reach 7 stars.
        </p>
        <p>Enter the current amount of shards you have toward the next star.</p>
        <p>If the unit is available through nodes, enter how many refreshes you will do for the nodes.</p>
        <p>Results update as you type.</p>
      </div>
    </section>
  );
}
