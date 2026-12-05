import Footer from '../components/layout/Footer.jsx'
import Navbar from '../components/layout/Navbar.jsx'
import Categories from '../sections/Categories.jsx'
import FeaturedSkills from '../sections/FeaturedSkills.jsx'
import Hero from '../sections/Hero.jsx'
import './Home.css'

function Home() {
  return (
    <div className="home">
      <Navbar />
      <main>
        <Hero />
        <Categories />
        <FeaturedSkills />
      </main>
      <Footer />
    </div>
  )
}

export default Home
