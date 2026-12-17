import { Link } from 'react-router-dom'
import { Card } from '../components'
import stadium from './images/image_1.webp'
import cricket from './images/image_2.webp'
import football from './images/image_3.webp'
import esports from './images/image_4.webp'

const sports = [['Cricket', '#38bdf8'], ['Football', '#34d399'], ['Badminton', '#f472b6'], ['Basketball', '#fb923c'], ['Volleyball', '#facc15'], ['Esports', '#a78bfa']]
const featured = [
  ['Metro Premier T20 Cup', 'Cricket', cricket],
  ['City Super League 2026', 'Football', football],
  ['Valorant Spike Series', 'Esports', esports],
]

export function Landing({ user }) {
  return (
    <>
      <section className="public-hero">
        <div className="public-wrap hero-grid">
          <div>
            <h1>Run every sport.<br />Follow every score.</h1>
            <p>Explore tournaments, follow teams, and check fixtures and results across six sports.</p>
            <div className="public-actions">
              <Link className="button" to="/tournaments">Explore tournaments</Link>
              <Link className="button secondary" to={user ? '/dashboard' : '/register'}>{user ? 'Open dashboard' : 'Create an account'}</Link>
            </div>
          </div>
          <div className="hero-media">
            <img src={stadium} alt="Floodlit multi-sport stadium at night" />
            <div className="hero-score"><span>Demo score · Northern Knights vs Coastal Titans</span><strong>184/4 (18.2 ov)</strong></div>
          </div>
        </div>
      </section>
      <section className="public-wrap public-section" aria-labelledby="sports-title">
        <h2 id="sports-title">Supported sports</h2>
        <div className="sport-grid">
          {sports.map(([sport, color]) => <Link key={sport} style={{ '--sport': color }} to={'/tournaments?sport=' + sport}>{sport}</Link>)}
        </div>
      </section>
      <section className="public-wrap public-section" aria-labelledby="featured-title">
        <div className="public-section-heading"><h2 id="featured-title">Featured tournaments</h2><Link to="/tournaments">View all tournaments →</Link></div>
        <div className="tournament-grid">
          {featured.map(([title, sport, image]) => (
            <Card key={title} className="tournament-card">
              <img src={image} alt="" loading="lazy" />
              <div><p>{sport} · Demo</p><h3>{title}</h3><Link to={'/tournaments?q=' + encodeURIComponent(title)}>Explore {title}</Link></div>
            </Card>
          ))}
        </div>
      </section>
    </>
  )
}
