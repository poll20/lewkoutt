
// import React, { useEffect, useRef, useState } from "react";
// import "./CategoriesLayout.css";
// import { NavLink } from "react-router-dom";
// import Cardforall from "./Cardforall";
// import { useBio } from "./BioContext";
// import { cloudinaryImg } from "../utils/cloudinariimg";

// const CategoriesLayout = () => {
//   const {
//     productdata,
//     fetchCategories,     // 🔥 paginated categories
//     hasMore,
//     fetchCoupons,
//     coupons,
//   } = useBio();

//   const [page, setPage] = useState(1);
//   const loaderRef = useRef(null);

//   /* =============================
//      1️⃣ Fetch categories (pagination)
//   ============================== */
//   useEffect(() => {
//     fetchCategories(page);
//   }, [page]);

//   /* =============================
//      2️⃣ Fetch coupons (once)
//   ============================== */
//   useEffect(() => {
//     fetchCoupons("all", "all");
//   }, []);

//   /* =============================
//      3️⃣ Intersection Observer
//   ============================== */
//   useEffect(() => {
//     const observer = new IntersectionObserver(
//       ([entry]) => {
//         if (entry.isIntersecting && hasMore) {
//           setPage((prev) => prev + 1);
//         }
//       },
//       { threshold: 1 }
//     );

//     if (loaderRef.current) observer.observe(loaderRef.current);

//     return () => observer.disconnect();
//   }, [hasMore]);

//   if (!productdata || !coupons) return null;

//   return (
//     <>
//       {[...productdata].map((cat, idx) => (
//         <div key={idx} className="horizontal-card-layout">
          
//           {/* Category Title */}
//           <span
//             style={{
//               textAlign: "start",
//               fontSize: "30px",
//               fontFamily: "'Great Vibes', cursive",
//               fontWeight: 800,
//             }}
//           >
//             {cat.category.charAt(0).toUpperCase() + cat.category.slice(1)}
//           </span>

//           {/* Parent Card */}
//           <div className="parent-card" style={{ borderRadius: "20px" }}>
//             <NavLink to={`/productmodel/${cat.category}`}>
//               <img
//                 src={cloudinaryImg(cat.image, 400)}
//                 alt={cat.title || "product"}
//                 className="parent-image"
//                 decoding="async"
//                 fetchpriority="low"
//               />
//             </NavLink>
//           </div>

//           {/* Child Cards */}
//           <div className="child-cards-wrapper">
//             <div className="child-cards">
//               {cat.productdetails.map((p, i) => (
//                 <div key={i} className="cate-card-done">
//                   <Cardforall
//                     id={p}
//                     discription={p.description}
//                     price={p.price}
//                     discountprice={p.discountprice}
//                     color={p.colors}
//                     image={p.image[0]}
//                     discount={p.discount}
//                     defaultcolor={p.defaultColor}
//                     coupons={coupons}
//                   />
//                 </div>
//               ))}
//             </div>
//           </div>

//           {/* View All Button */}
//           <NavLink to={`/productmodel/${cat.category}`} ><button className="catebtn" style={{width: '100%',
//     padding: '16px 0',
//     borderRadius: '12px',
//     background: 'white',
//     color: 'black',
//     border: 'none',
//     fontSize: '16px',
//     fontWeight: '600',
//     cursor: 'pointer',
//     transition: 'all 0.3s ease-in-out',
//     textTransform: 'uppercase',
//     letterSpacing: '0.5px',
//     boxShadow: '0 4px 15px rgba(0, 0, 0, 0.1)',
//     marginTop: '10px'}}>View All</button></NavLink>
//         </div>
//       ))}

//       {/* 🔥 Observer Target */}
//       <div ref={loaderRef} style={{ height: "1px" }} />
//     </>
//   );
// };

// export default CategoriesLayout;

// import React, { useEffect, useRef, useState } from "react";
// import "./CategoriesLayout.css";
// import { NavLink } from "react-router-dom";
// import Cardforall from "./Cardforall";
// import { useBio } from "./BioContext";
// import { cloudinaryImg } from "../utils/cloudinariimg";
// import cara1 from "../components/image/cara1.jpeg";
// import cara2 from "../components/image/cara2.jpeg";
// import cara3 from "../components/image/cara3.jpeg";
// import cara4 from "../components/image/cara4.jpeg";
// import cara5 from "../components/image/cara5.jpeg";
// const CategoriesLayout = () => {
//   const {
//     productdata,
//     fetchCategories,
//     hasMore,
//     fetchCoupons,
//     coupons,
//   } = useBio();

//   const [page, setPage] = useState(1);
//   const loaderRef = useRef(null);

//   useEffect(() => {
//     fetchCategories(page);
//   }, [page]);

//   useEffect(() => {
//     fetchCoupons("all", "all");
//   }, []);

//   useEffect(() => {
//     const observer = new IntersectionObserver(
//       ([entry]) => {
//         if (entry.isIntersecting && hasMore) {
//           setPage((prev) => prev + 1);
//         }
//       },
//       { threshold: 1 }
//     );
//     if (loaderRef.current) observer.observe(loaderRef.current);
//     return () => observer.disconnect();
//   }, [hasMore]);

//   if (!productdata || !coupons) return null;

//   return (
//     <>
//       {[...productdata].map((cat, idx) => (
//         <section key={idx} className="cat-section">

//           {/* ── Section header ── */}
//           <div className="cat-header">
//             <h2 className="cat-title">
//               {cat.category.charAt(0).toUpperCase() + cat.category.slice(1)}
//             </h2>
//             <NavLink to={`/productmodel/${cat.category}`} className="cat-see-all">
//               See all →
//             </NavLink>
//           </div>

//           {/* ── Banner image ── */}
//           <NavLink
//             to={`/productmodel/${cat.category}`}
//             className="cat-banner-link"
//           >
//             <div className="cat-banner">
//               <img
//                 src={cloudinaryImg(cat.image, 400)}
//                 alt={cat.category}
//                 className="cat-banner-img"
//                 decoding="async"
//                 fetchpriority="low"
//               />
//               <div className="cat-banner-overlay" />
//               <span className="cat-banner-label">
//                 Explore {cat.category.charAt(0).toUpperCase() + cat.category.slice(1)}
//               </span>
//             </div>
//           </NavLink>

//           {/* ── Horizontally scrolling product cards ── */}
//           <div className="cat-cards-wrapper">
//             <div className="cat-cards">
//               {cat.productdetails.map((p, i) => (
//                 <div key={i} className="cat-card-item">
//                   <Cardforall
//                     id={p}
//                     discription={p.description}
//                     price={p.price}
//                     discountprice={p.discountprice}
//                     color={p.colors}
//                     image={p.image[0]}
//                     discount={p.discount}
//                     defaultcolor={p.defaultColor}
//                     coupons={coupons}
//                   />
//                 </div>
//               ))}
//             </div>
//           </div>

//           {/* ── View all button ── */}
//           <NavLink to={`/productmodel/${cat.category}`} className="cat-view-all-link">
//             <button className="cat-view-all-btn">
//               View all {cat.category}
//             </button>
//           </NavLink>

//         </section>
//       ))}

//       {/* Infinite scroll sentinel */}
//       <div ref={loaderRef} style={{ height: "1px" }} />
//     </>
//   );
// };

// export default CategoriesLayout;



import React, { useEffect, useRef, useState } from "react";
import "./CategoriesLayout.css";
import { NavLink } from "react-router-dom";
import Cardforall from "./Cardforall";
import { useBio } from "./BioContext";

import cara1 from "../components/image/cara1.jpeg";
import cara2 from "../components/image/cara2.jpeg";
import cara3 from "../components/image/cara3.jpeg";
import cara4 from "../components/image/cara4.jpeg";
import cara5 from "../components/image/cara5.jpeg";
import cara6 from "../components/image/cara6.jpeg";
import cara77 from "../components/image/desi.png";
import cara8 from "../components/image/bags.png";
// import cara8 from "../components/image/bags.png";
import vacation from "../components/image/vacation.webp";
import pretty from "../components/image/pretty.webp";
import evening from "../components/image/evening.png";
import kurti from "../components/image/kurti.jpeg";
import jumpsiut from "../components/image/jumpsuit.jpeg";
import festive from "../components/image/fastive.jpeg";
import warm from "../components/image/warm.jpeg";
import cozy from "../components/image/cozy.jpeg";

import new3 from "../components/image/new3.jpeg";
import new2 from "../components/image/new2.jpeg";
import new1 from "../components/image/new1.webp";

import new4 from "../components/image/new4.jpeg";
import merry from "../components/image/marry.jpeg";





/* CATEGORY → BANNER IMAGE MAP (keys lowercase) */
const categoryBanners = {
  // jumpsuit: jumpsiut,
  "Merry & NYE":merry,
  "Pretty In Pastels": new2,
  "The Evening Edit": new1,
  "Jumpsuit": jumpsiut,
  "Chic & Casual": new3,
  // "The Cozy Edit": cozy,
  "Warm & Chic": warm,
  "Tops & Tunics":cara5,
  // kurti: kurti,
  "Desi Edit": kurti,
  // bag: cara8,
  "Handbags": cara8,
  "Festive Fits": new4,

  
  
  
};
const normalizedBanners = Object.fromEntries(
  Object.entries(categoryBanners).map(([name, img]) => [
    name.trim().toLowerCase(),
    img,
  ])
);

const fallbackBanner = pretty;



const CategoriesLayout = () => {
  const {
    productdata,
    fetchCategories,
    hasMore,
    fetchCoupons,
    coupons,
    loadingMore
  } = useBio();

  const [page, setPage] = useState(1);

  const loaderRef = useRef(null);

  /* STATIC BANNER IMAGES */
  // const bannerImages = [
  //   // cara1,
  //   pretty,
  //   evening,
  //   jumpsiut,
  //   vacation,
  //   cara5,
  //   kurti,
  //   cara8


  // ];

  useEffect(() => {
    fetchCategories(page);
  }, [page]);

  useEffect(() => {
    fetchCoupons("all", "all");
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && hasMore) {
          setPage((prev) => prev + 1);
        }
      },
      { threshold: 1 }
    );

    if (loaderRef.current) {
      observer.observe(loaderRef.current);
    }

    return () => observer.disconnect();
  }, [hasMore]);

  useEffect(() => {
  if (!loadingMore) return;

  const scrollbarWidth =
    window.innerWidth - document.documentElement.clientWidth;

  const prevPaddingRight = document.body.style.paddingRight;

  document.body.classList.add("scroll-locked");
  document.body.style.paddingRight = `${scrollbarWidth}px`;

  return () => {
    document.body.classList.remove("scroll-locked");
    document.body.style.paddingRight = prevPaddingRight;
  };
}, [loadingMore]);
console.log("category_name",productdata.map((c) => c.category));
  if (!productdata || !coupons) return null;

  return (
    <>
      {/* {[...productdata].map((cat, idx) => {
       
        const bannerImage =
          bannerImages[idx % bannerImages.length];

        return (
          <section key={idx} className="cat-section"> */}
          {[...productdata].map((cat) => {
  const key = cat.category.trim().toLowerCase();
  const bannerImage = normalizedBanners[key] || fallbackBanner;

  return (
    <section key={cat._id || cat.category} className="cat-section">
            {/* HEADER */}
            <div className="cat-header">
              <h2 className="cat-title">
                {cat.category.charAt(0).toUpperCase() +
                  cat.category.slice(1)}
              </h2>

              <NavLink
                to={`/productmodel/${cat.category}`}
                className="cat-see-all"
              >
                See all →
              </NavLink>
            </div>

            {/* BANNER */}
            <NavLink
              to={`/productmodel/${cat.category}`}
              className="cat-banner-link"
            >
              <div className="cat-banner">
                <img
                  src={bannerImage}
                  alt={cat.category}
                  className="cat-banner-img"
                  decoding="async"
                  fetchpriority="low"
                />

                <div className="cat-banner-overlay" />

                <span className="cat-banner-label">
                  Explore{" "}
                  {cat.category.charAt(0).toUpperCase() +
                    cat.category.slice(1)}
                </span>
              </div>
            </NavLink>

            {/* CARDS */}
            <div className="cat-cards-wrapper">
              <div className="cat-cards">
                {cat.productdetails.map((p, i) => (
                  <div
                    key={i}
                    className="cat-card-item"
                  >
                    <Cardforall
                      id={p}
                      discription={p.description}
                      price={p.price}
                      discountprice={p.discountprice}
                      color={p.colors}
                      image={p.image[0]}
                      discount={p.discount}
                      defaultcolor={p.defaultColor}
                      coupons={coupons}
                       onsale={p.onsale}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* VIEW ALL BTN */}
            <NavLink
              to={`/productmodel/${cat.category}`}
              className="cat-view-all-link"
            >
              <button className="cat-view-all-btn">
                View all {cat.category}
              </button>
            </NavLink>
          </section>
        );
      })}

      {/* INFINITE SCROLL */}
      <div
        ref={loaderRef}
        style={{ height: "1px" }}
      />
      {loadingMore && hasMore && (
  <div className="loading-more">
    <span className="spinner" />
    <p className="cat-see-all">Fetching more products...</p>
  </div>
)}
    </>
  );
};

export default CategoriesLayout;