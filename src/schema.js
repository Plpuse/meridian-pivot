const { buildSchema } = require('graphql');

const schema = buildSchema(`
  type CheckInResult {
    attendeeId: String!
    status: String!
    jobId: String
    message: String
  }

  type Query {
    checkInStatus(attendeeId: String!): CheckInResult
  }

  type Mutation {
    checkIn(attendeeId: String!): CheckInResult
  }
`);

module.exports = { schema };
