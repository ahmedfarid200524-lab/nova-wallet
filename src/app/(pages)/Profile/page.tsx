import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import React from 'react'
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { faUser } from '@fortawesome/free-solid-svg-icons';
import { faShield } from '@fortawesome/free-solid-svg-icons';
import { faBell } from '@fortawesome/free-solid-svg-icons';
import { faLock } from '@fortawesome/free-solid-svg-icons';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { faRightToBracket } from '@fortawesome/free-solid-svg-icons';
import Link from 'next/link';
import { UserField } from '@/_components/UserName';
import SignOutButton from '@/_components/ui/SignOutButton';


const Profile = () => {
  return (
    <div className="min-h-screen bg-[#F3F4FA] px-4 pb-32 pt-8 text-[#0B1030] sm:px-8 lg:px-9 lg:pb-10 lg:pt-7">
      <div className='text-2xl font-bold mb-4'>
        Profile
      </div>
      <div className='bg-white rounded-2xl w-full p-7 flex gap-2.5 mb-5'>
        <div className='rounded-4xl text-xl font-bold w-15 flex justify-center items-center h-15 bg-yellow-200'><p><UserField field='initials' /></p></div>
        <div>
          <p className='font-bold text-2xl'><UserField field='name' /></p>
          <p className='text-sm'><UserField field='email' /></p>
        </div>
      </div>

       <div className='bg-white rounded-3xl w-full p-5 flex flex-col gap-2.5'>

        <Link href='/Profile/Details' className=' flex justify-between gap-2.5 items-center border-b-2 border-gray-200 pb-4'>
          <div className='flex  gap-2.5 '> 
         <div className="w-12 h-12 rounded-xl bg-blue-200 flex justify-center items-center text-blue-700">
  <FontAwesomeIcon icon={faUser} />
        </div>
        <div>
          <p className='font-bold text-md'>Personal details</p>
          <p className='text-sm'>Name, phone and email</p>
        </div>
        </div>

        <div>
          <FontAwesomeIcon className='text-gray-300' icon={faChevronRight} />
        </div>

        </Link>
        
          

           <Link href='/Security' className=' flex justify-between gap-2.5 items-center border-b-2 border-gray-200 pb-4'>
          <div className='flex  gap-2.5 '> 
         <div className="w-12 h-12 rounded-xl bg-green-200 flex justify-center items-center text-green-700">
  <FontAwesomeIcon icon={faShield} />
        </div>
        <div>
          <p className='font-bold text-md'>Security</p>
          <p className='text-sm'>Password and biometrics</p>
        </div>
        </div>

        <div>
          <FontAwesomeIcon className='text-gray-300' icon={faChevronRight} />
        </div>

        </Link>


           <Link href='/Notifications' className=' flex justify-between gap-2.5 items-center border-b-2 border-gray-200 pb-4'>
          <div className='flex  gap-2.5 '> 
         <div className="w-12 h-12 rounded-xl bg-orange-200 flex justify-center items-center text-orange-700">
 <FontAwesomeIcon icon={faBell} />
        </div>
        <div>
          <p className='font-bold text-md'>Notifications</p>
          <p className='text-sm'>Alerts and preferences</p>
        </div>
        </div>

        <div>
          <FontAwesomeIcon className='text-gray-300' icon={faChevronRight} />
        </div>

        </Link>


           <Link href='/privacy' className=' flex justify-between gap-2.5 items-center border-b-2 border-gray-200 pb-4'>
          <div className='flex  gap-2.5 '> 
         <div className="w-12 h-12 rounded-xl bg-purple-200 flex justify-center items-center text-purple-700">
  <FontAwesomeIcon icon={faLock} />
        </div>
        <div>
          <p className='font-bold text-md'>Privacy</p>
          <p className='text-sm'>Permissions and data</p>
        </div>
        </div>

        <div>
          <FontAwesomeIcon className='text-gray-300' icon={faChevronRight} />
        </div>

        </Link>


           <Link href='/Help' className=' flex justify-between gap-2.5 items-center  '>
          <div className='flex  gap-2.5 '> 
         <div className="w-12 h-12 rounded-xl bg-gray-200 flex justify-center items-center text-gray-700">
  <FontAwesomeIcon icon={faCircleInfo} />
        </div>
        <div>
          <p className='font-bold text-md'>Help and support</p>
          <p className='text-sm'>Get help with your account</p>
        </div>
        </div>

        <div  >
          <FontAwesomeIcon className='text-gray-300' icon={faChevronRight} />
        </div>

        </Link>


      </div>


         <div className='bg-white rounded-3xl w-full p-5 flex justify-center mt-5 cursor-pointer '>
            <SignOutButton className='border-none bg-transparent text-red-600'><FontAwesomeIcon icon={faRightToBracket} /> Sign-out</SignOutButton>
          
         </div>
    </div>
  )
}

export default Profile