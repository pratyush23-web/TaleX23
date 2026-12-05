import { useEffect, useState } from 'react'
import TeacherCard from '../components/common/TeacherCard.jsx'
import { useNavigation } from '../context/NavigationContext.jsx'
import { useAuth } from '../context/useAuth.js'
import { exploreUsers } from '../services/api.js'
import './FeaturedSkills.css'

function FeaturedSkills() {
  const { navigate } = useNavigation()
  const { token } = useAuth()
  const [featuredTeachers, setFeaturedTeachers] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    exploreUsers({ limit: 4 }, token)
      .then((res) => {
        if (!cancelled) {
          setFeaturedTeachers(res?.data?.users || [])
        }
      })
      .catch(() => {
        if (!cancelled) setFeaturedTeachers([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [token])

  return (
    <section className="featured-section" id="connections">
      <div className="section-container">
        <div className="section-header">
          <span className="section-eyebrow">Live Peer Community</span>
          <h2 className="section-title">Skill Exchanges You&rsquo;ll Love</h2>
          <p className="section-sub">
            Connect with real students and professionals ready to teach and learn.
          </p>
        </div>

        {loading ? (
          <p className="section-sub">Loading community peers...</p>
        ) : featuredTeachers.length > 0 ? (
          <div className="teachers-grid">
            {featuredTeachers.map((t) => (
              <TeacherCard key={t.id || t._id} teacher={t} />
            ))}
          </div>
        ) : (
          <p className="section-sub">
            Be one of the first members on TaleX — sign up and list a skill you can teach!
          </p>
        )}

        <div className="featured-footer">
          <button
            type="button"
            className="see-all-btn"
            onClick={() => navigate('/explore')}
          >
            View All Skill Exchangers →
          </button>
        </div>
      </div>
    </section>
  )
}

export default FeaturedSkills
