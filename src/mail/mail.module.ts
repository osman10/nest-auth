// import { Module } from '@nestjs/common';
// import { MailService } from './mail.service.js';

// @Module({
//   providers: [MailService],
//   exports: [MailService],
// })
// export class MailModule {}


import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MailService } from './mail.service.js';

@Module({
  imports: [ConfigModule],
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}