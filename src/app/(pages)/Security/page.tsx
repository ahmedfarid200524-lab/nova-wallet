import React from 'react'
import Link from 'next/link'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { faUser } from '@fortawesome/free-solid-svg-icons';
import { faShield } from '@fortawesome/free-solid-svg-icons';
import { faBell } from '@fortawesome/free-solid-svg-icons';
import { faLock } from '@fortawesome/free-solid-svg-icons';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { faMobile } from '@fortawesome/free-solid-svg-icons';
import Toggle from '@/_components/toggler/Toggle';
import { faFingerprint } from '@fortawesome/free-solid-svg-icons';



const Security = () => {
  return (
    <div className="min-h-screen bg-[#F3F4FA] px-4 pb-32 pt-8 text-[#0B1030] sm:px-8 lg:px-9 lg:pb-10 lg:pt-7">
      <div className='text-2xl font-bold mb-4'>
        Security
      </div>
      <div className=' bg-[radial-gradient(circle_at_95%_0%,rgba(138,92,255,0.9),transparent_55%),radial-gradient(circle_at_0%_100%,rgba(61,90,254,0.8),transparent_60%)]
      bg-[#0F1850] rounded-2xl w-full p-7 flex gap-2.5 mb-5'>
        <div className='rounded-4xl text-xl font-bold w-15 flex justify-center items-center h-15 bg-yellow-200'><p>A</p></div>
        <div>
          <p className='font-bold text-2xl text-white'>Good protection</p>
          <p className='text-sm text-white'>Turn on two-factor to reach Strong</p>
        </div>
      </div>

       <div className='bg-white rounded-3xl w-full p-5 flex flex-col gap-2.5'>

        <Link href='/Security/Password' className=' flex justify-between gap-2.5 items-center border-b-2 border-gray-200 pb-4'>
          <div className='flex  gap-2.5 items-center '> 
         <div className="w-12 h-12 rounded-xl bg-blue-200 flex justify-center items-center text-blue-700">
  <FontAwesomeIcon icon={faLock} />
        </div>
        <div>
          <p className='font-bold text-md'>Password</p>
          <p className='text-sm'>Changed 3 months ago</p>
        </div>
        </div>

        <div>
          <FontAwesomeIcon className='text-gray-300' icon={faChevronRight} />
        </div>

        </Link>
        
          

           <div className=' flex justify-between gap-2.5 items-center border-b-2 border-gray-200 pb-4'>
          <div className='flex  gap-2.5 items-center '> 
         <div className="w-12 h-12 rounded-xl bg-green-200 flex justify-center items-center text-green-700">
  <FontAwesomeIcon icon={faFingerprint} />
        </div>
        <div>
          <p className='font-bold text-md'>Biometric sign-in</p>
          <p className='text-sm'>Face ID or fingerprint</p>
        </div>
        </div>

        <div>
         <Toggle/>
        </div>

        </div>


           <div className=' flex justify-between gap-2.5 items-center border-b-2 border-gray-200 pb-4'>
          <div className='flex  gap-2.5  items-center'> 
         <div className="w-12 h-12 rounded-xl bg-orange-200 flex justify-center items-center text-orange-700">
 <FontAwesomeIcon icon={faMobile} />
        </div>
        <div>
          <p className='font-bold text-md'>Two-factor authentication</p>
          <p className='text-sm'>Code on every new device</p>
        </div>
        </div>

        <div>
            <Toggle/>
        </div>

        </div>


           <div className=' flex justify-between gap-2.5 items-center '>
          <div className='flex items-center  gap-2.5 '> 
         <div className="w-12 h-12 rounded-xl bg-purple-200 flex justify-center items-center text-purple-700">
  <FontAwesomeIcon icon={faBell} />
        </div>
        <div>
          <p className='font-bold text-md'>Payment alerts</p>
          <p className='text-sm'>Instant push for every payment</p>
        </div>
        </div>

        <div>
           <Toggle/>
        </div>

        </div>


        


      </div></div>
  )
}

export default Security