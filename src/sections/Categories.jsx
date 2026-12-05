import { useNavigation } from '../context/NavigationContext.jsx'
import { CATEGORIES } from '../data/categoriesData.js'
import './Categories.css'

/* ── Sub-components ────────────────────────────────────── */
function CategoryCard({ emoji, name, count, color, onSelect }) {
  return (
    <button
      className={`cat-card cat-${color}`}
      type="button"
      aria-label={`Browse ${name}`}
      onClick={() => onSelect(name)}
    >
      <span className="cat-emoji" aria-hidden="true">{emoji}</span>
      <span className="cat-name">{name}</span>
      <span className="cat-count">{count}</span>
      <span className="cat-arrow" aria-hidden="true">→</span>
    </button>
  )
}

/* ── Component ─────────────────────────────────────────── */
function Categories() {
  const { navigate } = useNavigation()

  const handleSelectCategory = (categoryName) => {
    navigate('/explore', { category: categoryName })
  }

  return (
    <section className="categories-section" id="explore">
      <div className="section-container">
        <div className="section-header">
          <span className="section-eyebrow">Browse by Category</span>
          <h2 className="section-title">Explore Every Skill Domain</h2>
          <p className="section-sub">
            From code to creativity — find the perfect skill to teach or learn.
          </p>
        </div>

        <div className="categories-grid">
          {CATEGORIES.map(cat => (
            <CategoryCard key={cat.name} {...cat} onSelect={handleSelectCategory} />
          ))}
        </div>
      </div>
    </section>
  )
}

export default Categories
