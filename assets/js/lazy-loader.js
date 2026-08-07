document.addEventListener("DOMContentLoaded", function () {
  const placeholders = document.querySelectorAll(".section-placeholder");

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries, observer) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const placeholder = entry.target;
          loadSection(placeholder);
          observer.unobserve(placeholder);
        }
      });
    }, {
      rootMargin: "0px 0px 800px 0px" // Prefetch when 800px away from viewport
    });

    placeholders.forEach(placeholder => {
      observer.observe(placeholder);
    });
  } else {
    // Fallback for older browsers
    placeholders.forEach(placeholder => {
      loadSection(placeholder);
    });
  }

  function loadSection(placeholder) {
    const src = placeholder.getAttribute("data-src");
    fetch(src)
      .then(response => {
        if (!response.ok) {
          throw new Error(`Failed to fetch ${src}`);
        }
        return response.text();
      })
      .then(html => {
        const temp = document.createElement('div');
        temp.innerHTML = html;
        const newContent = temp.firstElementChild;
        
        placeholder.replaceWith(newContent);
        reinitializeScripts(newContent);
      })
      .catch(err => console.error(err));
  }

  function reinitializeScripts(section) {
    // Re-initialize AOS animations
    if (typeof AOS !== 'undefined') {
      AOS.refreshHard();
    }
    
    // Re-initialize Testimonials Swiper
    if (section.id === 'testimonials' && typeof Swiper !== 'undefined') {
      new Swiper('.testimonials-slider', {
        speed: 600,
        loop: true,
        autoplay: {
          delay: 5000,
          disableOnInteraction: false
        },
        slidesPerView: 'auto',
        pagination: {
          el: '.swiper-pagination',
          type: 'bullets',
          clickable: true
        },
        breakpoints: {
          320: { slidesPerView: 1, spaceBetween: 20 },
          1200: { slidesPerView: 3, spaceBetween: 20 }
        }
      });
    }

    // Attach Contact Form AJAX Listener
    if (section.id === 'contact') {
      const contactForm = section.querySelector('#contact-form');
      if (contactForm) {
        contactForm.addEventListener('submit', function (e) {
          e.preventDefault();
          const form = e.target;
          const data = new FormData(form);
          const button = form.querySelector('button[type="submit"]');
          button.innerHTML = 'Sending...';
          button.disabled = true;

          if (!navigator.onLine) {
            if (typeof showSnackbar === 'function') {
              showSnackbar("No internet connection. Please check your network.", true);
            }
            button.innerHTML = 'Send Message';
            button.disabled = false;
            return;
          }

          fetch(form.action, {
            method: form.method,
            body: data,
            headers: { 'Accept': 'application/json' }
          }).then(response => {
            if (response.ok) {
              form.reset();
              if (typeof showSnackbar === 'function') showSnackbar("Your message has been sent successfully!");
            } else {
              if (typeof showSnackbar === 'function') showSnackbar("Oops! There was a problem submitting your form.", true);
            }
          }).catch(error => {
            if (!navigator.onLine) {
              if (typeof showSnackbar === 'function') showSnackbar("No internet connection. Please check your network.", true);
            } else {
              if (typeof showSnackbar === 'function') showSnackbar("Oops! There was a problem submitting your form.", true);
            }
          }).finally(() => {
            button.innerHTML = 'Send Message';
            button.disabled = false;
          });
        });
      }
    }
  }
});
