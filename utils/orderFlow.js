// Order status state machine (report section 6.1)
// Placed > Accepted > Preparing > Ready > PickedUp > OnTheWay > Delivered  (or Cancelled)

const STATUSES = ['Placed', 'Accepted', 'Preparing', 'Ready', 'PickedUp', 'OnTheWay', 'Delivered', 'Cancelled'];

// Orders that are still "in progress"
const ACTIVE = ['Placed', 'Accepted', 'Preparing', 'Ready', 'PickedUp', 'OnTheWay'];

// Which role may move an order from one status to which next status.
// Anything not listed here is refused, so states can't be skipped or reversed.
const TRANSITIONS = {
  restaurant: {
    Placed: ['Accepted', 'Cancelled'], // accept or reject
    Accepted: ['Preparing', 'Cancelled'],
    Preparing: ['Ready'],
  },
  rider: {
    Ready: ['PickedUp'],
    PickedUp: ['OnTheWay'],
    OnTheWay: ['Delivered'],
  },
  customer: {
    Placed: ['Cancelled'], // cancellation only in early states
    Accepted: ['Cancelled'],
  },
};

function canTransition(role, from, to) {
  return (TRANSITIONS[role]?.[from] || []).includes(to);
}

module.exports = { STATUSES, ACTIVE, TRANSITIONS, canTransition };
