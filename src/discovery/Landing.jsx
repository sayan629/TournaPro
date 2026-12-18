import { Link } from 'react-router-dom'
import stadium from './images/image_1.webp'
import { TournamentCard } from './TournamentCard'
import { sports, tournaments } from './tournaments'

export function Landing({ user, visibleEvents, live }) {
  return (
    <>
      <section className="public-hero animate-in">
        <div className="public-wrap hero-grid">
          <div>
            <h1>Run every sport.<br />Follow every score.</h1>
            <p>Explore tournaments, follow players and teams, and check fixtures and results across seven sports.</p>
            <div className="public-actions">
              <Link className="button animate-pop" to="/tournaments">Explore tournaments</Link>
              <Link className="button animate-pop secondary" to={user ? '/dashboard' : '/register'}>{user ? 'Open dashboard' : 'Create an account'}</Link>
            </div>
          </div>
          <div className="hero-media">
            <img className="animate-float" src={stadium} alt="Floodlit multi-sport stadium at night" />
            {!live && <div className="hero-score"><span>Demo score · Northern Knights vs Coastal Titans</span><strong>184/4 (18.2 ov)</strong></div>}
          </div>
        </div>
      </section>
      <section className="public-wrap public-section animate-in" aria-labelledby="sports-title">
        <h2 id="sports-title">Supported sports</h2>
        <div className="sport-grid">
          {sports.map(([sport, color]) => <Link key={sport} style={{ '--sport': color }} to={'/tournaments?sport=' + sport}>{sport}</Link>)}
        </div>
      </section>
      <section className="public-wrap public-section animate-in" aria-labelledby="featured-title">
        <div className="public-section-heading"><h2 id="featured-title">Featured tournaments</h2><Link to="/tournaments">View all tournaments →</Link></div>
        <div className="tournament-grid">
          {(live ? visibleEvents.slice(0, 3) : tournaments.slice(0, 3).filter(event => visibleEvents.some(item => item.slug === event.slug))).map(event => <TournamentCard key={event.slug} event={event} heading="h3" />)}
        </div>
      </section>
    </>
  )
}
