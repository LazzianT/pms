# Project Modal Polish

- **Intent:** Make the create-project form feel intentional and consistent with PMS workspace UI; preserve existing workflow and copy.
- **Scope:** Polish only the project modal/form controls: labels, inputs, priority select, date input, member picker/results, and action buttons. Keep responsive behavior, keyboard focus, reduced-motion support, and dropdown visibility.
- **Non-goals:** Redesign workspace screens, change project behavior/API, add dependencies, or invent content.
- **Approaches:** A) Refine the project form only, minimizing visual and regression scope. B) Restyle the broader workspace and form together, requiring a larger QA pass. **Chosen: A**, because workspace is already coherent and the request targets basic-looking controls.
- **Direction:** Inherit the existing workspace palette, typography, spacing, and restrained surface styling. Operate mode; ENERGY 1 / RHYTHM 1 / MOTION 1. Motion only for useful short feedback; honor reduced motion.
- **Builder calls:** Keep native form controls where useful; ensure focus visibility, touch targets, mobile fit, modal scroll behavior, and search overlay stacking. Verify in Playwright at desktop and mobile sizes.
